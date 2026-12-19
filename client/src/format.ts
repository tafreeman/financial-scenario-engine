/**
 * Display formatters for money, counts and percentages.
 *
 * Signs are decided from the value as it will be shown, so a value that rounds
 * to zero carries no sign: -0.3 dollars is "$0", not "$-0" or "-$0". The server's
 * narrative renderer (server/engine/narrative.ts) uses the same rule for deltas.
 */

/** True when n displays as zero at `decimals` places. */
function roundsToZero(n: number, decimals: number): boolean {
  return Number(n.toFixed(decimals)) === 0;
}

/** "+" or "-" for a delta shown at `decimals` places, or "" when it shows as zero. */
function deltaSign(n: number, decimals: number): string {
  if (roundsToZero(n, decimals)) return "";
  return n > 0 ? "+" : "-";
}

/** Format a number as a dollar string: "$1,234", "-$1,234", or "$0" when it rounds to zero. */
export function fmt(n: number): string {
  const rounded = Math.round(Math.abs(n));
  const sign = n < 0 && rounded !== 0 ? "-" : "";
  return sign + "$" + rounded.toLocaleString("en-US");
}

/** Format a signed dollar delta: "+$1,234", "-$1,234", or "$0" when it rounds to zero. */
export function fmtDelta(n: number): string {
  return deltaSign(n, 0) + fmt(Math.abs(n));
}

/** Format a signed delta at `decimals` places: "+2", "-1.5", or "0.0" when it rounds to zero. */
export function fmtSigned(n: number, decimals = 0): string {
  return deltaSign(n, decimals) + Math.abs(n).toFixed(decimals);
}

/** Format a signed percentage delta: "+3.2%", "-1.5%", or "0.0%" when it rounds to zero. */
export function fmtPctDelta(n: number): string {
  return `${fmtSigned(n, 1)}%`;
}

/** Return a Tailwind color class based on whether the delta is positive/negative */
export function deltaColor(n: number, invertPositive = false): string {
  if (n === 0) return "text-steel-500";
  const isGood = invertPositive ? n < 0 : n > 0;
  return isGood ? "text-emerald-600" : "text-red-600";
}
