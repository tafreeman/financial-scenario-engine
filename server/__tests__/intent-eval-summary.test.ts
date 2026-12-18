/**
 * The intent eval's summary arithmetic and accuracy gate, exercised through
 * the functions main() itself calls (summarizeEval, passesAccuracyGate)
 * rather than a re-statement of them. Offline: no model call, no network.
 */

import { describe, it, expect } from "vitest";
import { INTENT_CORPUS_ACCURACY_THRESHOLD } from "../evals/eval-config.js";
import {
  passesAccuracyGate,
  summarizeEval,
  type CaseResult,
} from "../evals/run-intent-eval.js";

const RUN = { runDate: "2026-12-18T00:00:00.000Z", model: "m", endpoint: "e" };

function result(id: string, over: Partial<CaseResult> = {}): CaseResult {
  return {
    id,
    query: `q-${id}`,
    expected: { action: "burn_rate_check" },
    actual: { action: "burn_rate_check" },
    actionMatch: true,
    matchedAlternative: false,
    fieldMatches: {},
    fieldScore: 1,
    ...over,
  };
}
const miss = (id: string, over: Partial<CaseResult> = {}) =>
  result(id, { actual: { action: "add" }, actionMatch: false, fieldScore: 0.5, ...over });
const parseFail = (id: string, code: string, over: Partial<CaseResult> = {}) =>
  result(id, { actual: null, actionMatch: false, fieldScore: 0, parseFailureCode: code, ...over });
const transportError = (id: string, over: Partial<CaseResult> = {}) =>
  result(id, { actual: null, actionMatch: false, fieldScore: 0, error: "HTTP 503", ...over });

describe("summarizeEval — one denominator for every headline number", () => {
  const cases = [
    result("a"), result("b"), result("c", { fieldScore: 0.5 }),
    miss("d"),
    parseFail("e", "invalid_json"), parseFail("f", "provider_error"), parseFail("g", "invalid_json"),
    transportError("h"),
  ];
  const s = summarizeEval(cases, RUN);

  it("counts every case exactly once as pass, fail or error", () => {
    expect(s.corpusSize).toBe(8);
    expect(s.passCount).toBe(3);
    expect(s.failCount).toBe(4); // one wrong action + three typed parse failures
    expect(s.errorCount).toBe(1);
    expect(s.passCount + s.failCount + s.errorCount).toBe(s.corpusSize);
    expect(s.parseFailureCount).toBe(3);
  });

  it("divides accuracy and mean field score by the full corpus, errors scored 0", () => {
    expect(s.actionAccuracy).toBe(3 / 8);
    expect(s.meanFieldScore).toBeCloseTo((1 + 1 + 0.5 + 0.5) / 8, 12);
  });

  it("stratifies parse failures by code without changing any count", () => {
    expect(s.parseFailuresByCode).toEqual({ invalid_json: 2, provider_error: 1 });
  });

  it("carries the run metadata and every case into the artifact", () => {
    expect(s).toMatchObject(RUN);
    expect(s.cases).toBe(cases);
    expect(s.actionAccuracyExcludingAdversarial).toBeUndefined();
  });
});

describe("summarizeEval — categories", () => {
  const s = summarizeEval(
    [
      result("a"), miss("b"),
      result("c", { category: "adversarial" }),
      transportError("d", { category: "adversarial" }),
      parseFail("e", "invalid_operation", { category: "adversarial" }),
    ],
    RUN,
  );

  it("gives each category its own denominator, untagged cases under core", () => {
    expect(s.categoryBreakdown.map((c) => [c.category, c.passCount, c.corpusSize])).toEqual([
      ["adversarial", 1, 3],
      ["core", 1, 2],
    ]);
    const adversarial = s.categoryBreakdown[0]!;
    expect(adversarial.actionAccuracy).toBe(1 / 3);
    expect(adversarial.failCount).toBe(1);
    expect(adversarial.errorCount).toBe(1);
    expect(adversarial.parseFailuresByCode).toEqual({ invalid_operation: 1 });
  });

  it("reports accuracy without the adversarial slice, informationally", () => {
    expect(s.actionAccuracyExcludingAdversarial).toBe(1 / 2);
    expect(s.actionAccuracy).toBe(2 / 5);
  });
});

describe("empty corpus", () => {
  it("scores 0 rather than NaN, and fails the gate", () => {
    const s = summarizeEval([], RUN);
    expect(s.corpusSize).toBe(0);
    expect(s.actionAccuracy).toBe(0);
    expect(s.meanFieldScore).toBe(0);
    expect(s.categoryBreakdown).toEqual([]);
    expect(passesAccuracyGate(s.actionAccuracy)).toBe(false);
  });
});

describe("passesAccuracyGate — the committed threshold", () => {
  it("defaults to the 0.85 threshold in eval-config.ts", () => {
    expect(INTENT_CORPUS_ACCURACY_THRESHOLD).toBe(0.85);
    expect(passesAccuracyGate(0.85)).toBe(true);
    expect(passesAccuracyGate(0.849)).toBe(false);
  });

  it("passes at and above the threshold, fails below it", () => {
    expect(passesAccuracyGate(1, 0.9)).toBe(true);
    expect(passesAccuracyGate(0.9, 0.9)).toBe(true);
    expect(passesAccuracyGate(0.9 - Number.EPSILON, 0.9)).toBe(false);
  });
});
