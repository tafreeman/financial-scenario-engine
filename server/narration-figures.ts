/**
 * Deterministic check that the dollar amounts and percentages in
 * model-written narration appear in the engine's own results.
 *
 * The engine computes every figure; the model only writes prose about them
 * (see docs/guide/ai-workflows.md). The narration prompt asks the model to
 * reuse the pre-computed numbers, but nothing enforced it, and the
 * faithfulness judge in server/evals/ is advisory and offline. This check
 * runs on every model-written narrative and lists any figure it cannot find
 * in the results, so a reader can tell a quoted number from an invented one.
 *
 * It is deliberately narrow and lenient:
 *   - Only "$" amounts and "%" values are checked. Bare numbers (dates,
 *     months, headcounts) are skipped to avoid false alarms.
 *   - A figure matches when some number in the results is within one unit
 *     of the last digit the text shows, so rounding and truncation both pass
 *     ("$1.2M" matches 1.1M to 1.3M), and sign is ignored ("fell by
 *     $5,000" matches -5000).
 *   - A percentage also matches a fraction in the results (0.245 -> 24.5%).
 * An unmatched figure is "not found in the results", not proven wrong: the
 * model may have added two numbers itself. So the figure stays in the text,
 * with a label after it, and is not removed.
 */

export interface NarrationFigureCheck {
  /** How many "$" and "%" figures the text contained. */
  checked: number;
  /** Figures, as written, that no number in the results supports. */
  unsupported: string[];
}

const MULTIPLIERS: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  mm: 1e6,
  million: 1e6,
  b: 1e9,
  bn: 1e9,
  billion: 1e9,
};

// "$1,234.56", "-$5,000", "$1.2M", "$45 thousand"
const DOLLAR_RE = /\$\s?(\d+(?:,\d{3})*(?:\.\d+)?)(?:\s?(k|mm|m|bn|b|thousand|million|billion)\b)?/gi;
// "24.5%", "3 %"
const PERCENT_RE = /(\d+(?:,\d{3})*(?:\.\d+)?)\s?%/g;

/** Every finite number in a JSON-like value, as absolute values. */
function collectNumbers(value: unknown, out: number[] = [], depth = 0): number[] {
  if (depth > 32) return out;
  if (typeof value === "number") {
    if (Number.isFinite(value)) out.push(Math.abs(value));
  } else if (Array.isArray(value)) {
    for (const item of value) collectNumbers(item, out, depth + 1);
  } else if (value !== null && typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) {
      collectNumbers(item, out, depth + 1);
    }
  }
  return out;
}

function decimals(digits: string): number {
  const dot = digits.indexOf(".");
  return dot === -1 ? 0 : digits.length - dot - 1;
}

/** True when some candidate is within one display step of `shown`. */
function supported(shown: number, step: number, candidates: number[]): boolean {
  const tolerance = step + 1e-9;
  return candidates.some((n) => Math.abs(n - shown) < tolerance);
}

export function checkNarrationFigures(text: string, results: unknown): NarrationFigureCheck {
  const numbers = collectNumbers(results);
  const asPercents = numbers.map((n) => n * 100);
  const unsupported: string[] = [];
  let checked = 0;

  const note = (figure: string) => {
    const trimmed = figure.trim();
    if (!unsupported.includes(trimmed)) unsupported.push(trimmed);
  };

  for (const match of text.matchAll(DOLLAR_RE)) {
    checked += 1;
    const digits = (match[1] ?? "").replace(/,/g, "");
    const multiplier = (match[2] && MULTIPLIERS[match[2].toLowerCase()]) || 1;
    const shown = Number(digits) * multiplier;
    const step = 10 ** -decimals(digits) * multiplier;
    if (!supported(shown, step, numbers)) note(match[0]);
  }

  for (const match of text.matchAll(PERCENT_RE)) {
    checked += 1;
    const digits = (match[1] ?? "").replace(/,/g, "");
    const shown = Number(digits);
    const step = 10 ** -decimals(digits);
    if (!supported(shown, step, numbers) && !supported(shown, step, asPercents)) {
      note(match[0]);
    }
  }

  return { checked, unsupported };
}

/** Put "(unverified)" after each figure that `check` lists as unsupported. */
export function labelUnsupportedFigures(text: string, check: NarrationFigureCheck): string {
  // Reusing the check's patterns matches whole figures, so "$5" never hits "$50".
  const label = (figure: string) =>
    check.unsupported.includes(figure.trim()) ? `${figure} (unverified)` : figure;
  return text.replace(DOLLAR_RE, label).replace(PERCENT_RE, label);
}
