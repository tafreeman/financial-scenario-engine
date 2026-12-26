import { describe, it, expect } from "vitest";
import {
  calcPersonMarginPct,
  calcPersonMarginDollars,
  calcGrossMarginPct,
  calcContributionMargin,
  calcLaborMultiplier,
  calcProjectMargin,
} from "../margin.js";
import type { StaffingRecord } from "../types.js";

// Expected values here are worked out by hand and written as literals. Repeating
// the formula, or importing the engine's constants, would let a wrong formula or
// constant agree with itself.

function makeStaff(overrides: Partial<StaffingRecord> = {}): StaffingRecord {
  return {
    id: 1, project_id: 1, project_name: "Test", labor_category_id: 1,
    labor_category: "Senior Developer", person_name: "Test",
    hours_per_week: 40, bill_rate: 245, cost_rate: 185, is_active: 1,
    ...overrides,
  };
}

describe("calcPersonMarginPct", () => {
  it.each([
    // 60 / 245 = 12 / 49, which has no short decimal form
    { bill: 245, cost: 185, pct: 24.4897959184 },
    // 67 / 200: lost if the result is rounded to a whole percent
    { bill: 200, cost: 133, pct: 33.5 },
    // 0.01 / 250: lost if the result is rounded to two decimals
    { bill: 250, cost: 249.99, pct: 0.004 },
    // -30 / 120: a loss keeps its sign, and the base is the bill rate, not the cost
    { bill: 120, cost: 150, pct: -25 },
  ])("billing $bill at a cost of $cost is a margin of $pct%", ({ bill, cost, pct }) => {
    expect(calcPersonMarginPct(bill, cost)).toBeCloseTo(pct, 8);
  });

  it("returns 0 when bill_rate is 0", () => {
    expect(calcPersonMarginPct(0, 100)).toBe(0);
  });
});

describe("calcPersonMarginDollars", () => {
  it.each([
    // $60 × 40 h = $2,400 a week, × 52 / 12. At 4.33 weeks a month it would be $10,392 (#22).
    { bill: 245, cost: 185, hours: 40, dollars: 10_400 },
    // $12.85 × 37.5 h = $481.875 a week, $25,057.50 a year
    { bill: 101.25, cost: 88.4, hours: 37.5, dollars: 2088.125 },
    // -$30 × 30 h = -$900 a week, -$46,800 a year
    { bill: 100, cost: 130, hours: 30, dollars: -3900 },
  ])("$hours h/week billed at $bill and costing $cost earns $dollars a month", ({ bill, cost, hours, dollars }) => {
    expect(calcPersonMarginDollars(bill, cost, hours)).toBeCloseTo(dollars, 6);
  });

  it("returns 0 at zero hours", () => {
    expect(calcPersonMarginDollars(245, 185, 0)).toBe(0);
  });
});

describe("calcGrossMarginPct", () => {
  it.each([
    { revenue: 1000, cost: 700, pct: 30 },
    { revenue: 7, cost: 5, pct: 28.5714285714 }, // 2 / 7
    { revenue: 300, cost: 400, pct: -33.3333333333 }, // a loss, over revenue; over cost it is -25
  ])("revenue $revenue at a cost of $cost is a margin of $pct%", ({ revenue, cost, pct }) => {
    expect(calcGrossMarginPct(revenue, cost)).toBeCloseTo(pct, 8);
  });

  it("returns 0 for zero revenue", () => {
    expect(calcGrossMarginPct(0, 100)).toBe(0);
  });

  it("returns 100% when cost is 0", () => {
    expect(calcGrossMarginPct(1000, 0)).toBe(100);
  });
});

describe("calcContributionMargin", () => {
  it("returns revenue - direct costs", () => {
    expect(calcContributionMargin(1000, 700)).toBe(300);
  });
});

describe("calcLaborMultiplier", () => {
  it("returns revenue / labor cost", () => {
    expect(calcLaborMultiplier(300, 100)).toBe(3);
  });

  it("returns 0 for zero labor cost", () => {
    expect(calcLaborMultiplier(300, 0)).toBe(0);
  });
});

describe("calcProjectMargin", () => {
  it("weights each person by hours and reports the same margin in every field", () => {
    const result = calcProjectMargin([
      makeStaff({ bill_rate: 245, cost_rate: 185, hours_per_week: 40 }), // $9,800 in, $7,400 out
      makeStaff({ bill_rate: 120, cost_rate: 150, hours_per_week: 20 }), // $2,400 in, $3,000 out
    ]);

    // Per week: $12,200 revenue, $10,400 cost, $1,800 margin.
    expect(result.margin_dollars_annual).toBeCloseTo(93_600, 6); // × 52
    expect(result.margin_dollars_monthly).toBeCloseTo(7_800, 6); // ÷ 12
    expect(result.contribution_margin).toBeCloseTo(7_800, 6);
    expect(result.margin_pct).toBeCloseTo(14.7540983607, 8); // 1,800 / 12,200 = 9 / 61
    expect(result.gross_margin_pct).toBeCloseTo(14.7540983607, 8);
    expect(result.net_direct_labor_multiplier).toBeCloseTo(1.1730769231, 8); // 12,200 / 10,400 = 61 / 52
  });

  it("returns 0 margin for zero staffing", () => {
    const result = calcProjectMargin([]);
    expect(result.margin_pct).toBe(0);
    expect(result.margin_dollars_monthly).toBe(0);
  });
});
