/**
 * server/narration-figures.ts: model-written narration is checked against
 * the engine's own numbers, so an invented "$" or "%" figure is listed
 * rather than shown as if the engine had computed it.
 */

import { describe, it, expect } from "vitest";
import { checkNarrationFigures, labelUnsupportedFigures } from "../narration-figures.js";

const results = {
  before: { monthly_burn: 84_250.4, margin_pct: 24.53 },
  after: { monthly_burn: 91_870.9, margin_pct: 18.2 },
  delta: { monthly_burn: 7_620.5, margin: -0.0633 },
  portfolio_total: 1_234_567,
};

describe("checkNarrationFigures", () => {
  it("accepts figures quoted from the results at the precision shown", () => {
    const text =
      "Burn rises from $84,250 to $91,871 a month, an increase of $7,620. " +
      "Margin falls from 24.5% to 18.2%. The portfolio holds $1.2M.";
    const check = checkNarrationFigures(text, results);
    expect(check.unsupported).toEqual([]);
    expect(check.checked).toBe(6);
  });

  it("ignores sign, so a decrease quoted as a positive amount passes", () => {
    const check = checkNarrationFigures("Margin drops 6.3%.", results);
    expect(check.unsupported).toEqual([]);
  });

  it("matches a fraction in the results to a percentage in the text", () => {
    const check = checkNarrationFigures("a 6.33% decline", { margin: -0.0633 });
    expect(check.unsupported).toEqual([]);
  });

  it("lists invented dollar amounts and percentages, once each", () => {
    const text =
      "Burn rises to $95,000, saving $12,500 a month and lifting margin to 31.0%. " +
      "Again: $95,000.";
    const check = checkNarrationFigures(text, results);
    expect(check.unsupported).toEqual(["$95,000", "$12,500", "31.0%"]);
    expect(check.checked).toBe(4);
  });

  it("rejects a figure that is off by more than its last shown digit", () => {
    const check = checkNarrationFigures("$84,253 a month", results);
    expect(check.unsupported).toEqual(["$84,253"]);
  });

  it("reads K, M and B suffixes and word multipliers", () => {
    const check = checkNarrationFigures(
      "About $7.6K more, a $1.23 million portfolio, not $2B.",
      results,
    );
    expect(check.unsupported).toEqual(["$2B"]);
  });

  it("does not swallow a trailing comma into the figure", () => {
    const check = checkNarrationFigures("It costs $99,000, which is new.", results);
    expect(check.unsupported).toEqual(["$99,000"]);
  });

  it("skips bare numbers such as dates, months and headcounts", () => {
    const check = checkNarrationFigures("In 2027, 3 people over 14 months.", results);
    expect(check).toEqual({ checked: 0, unsupported: [] });
  });

  it("walks arrays of scenarios, as the V3 route passes them", () => {
    const explored = [{ delta: { cost: -12_000 } }, { delta: { cost: 4_500 } }];
    const check = checkNarrationFigures("Option A saves $12,000; option B costs $4,500.", explored);
    expect(check.unsupported).toEqual([]);
  });

  it("treats every figure as unsupported when there are no results", () => {
    const check = checkNarrationFigures("$1,000 and 5%", []);
    expect(check.unsupported).toEqual(["$1,000", "5%"]);
  });
});

describe("labelUnsupportedFigures", () => {
  const label = (text: string, results: unknown) =>
    labelUnsupportedFigures(text, checkNarrationFigures(text, results));

  it("leaves text alone when every figure is supported", () => {
    expect(label("Saves $5 a month.", { saving: 5 })).toBe("Saves $5 a month.");
  });

  it("labels every occurrence of an unsupported figure", () => {
    expect(label("Costs $999. Yes, $999.", { cost: 5 })).toBe(
      "Costs $999 (unverified). Yes, $999 (unverified).",
    );
  });

  it("does not touch a longer figure that starts or ends the same way", () => {
    expect(label("$5, $50, $5,000 and $5M", { a: 50, b: 5000, c: 5_000_000 })).toBe(
      "$5 (unverified), $50, $5,000 and $5M",
    );
    expect(label("5% is not 15% or 2.5%", { a: 15, b: 2.5 })).toBe(
      "5% (unverified) is not 15% or 2.5%",
    );
  });
});
