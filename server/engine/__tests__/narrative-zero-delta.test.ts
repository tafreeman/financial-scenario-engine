import { describe, it, expect } from "vitest";
import { generateNarrative } from "../narrative.js";
import type { ScenarioImpact, ScenarioResult } from "../types.js";

function state(cost: number, months: number, fte: number, marginPct: number) {
  return {
    labor: {
      monthly_cost: cost, monthly_revenue: 95000,
      annual_cost: cost * 12, annual_revenue: 1140000,
      blended_cost_rate: 170, blended_bill_rate: 210,
      fte_count: fte, headcount: 3,
    },
    margin: {
      margin_pct: marginPct, margin_dollars_monthly: 18500,
      margin_dollars_annual: 222000, gross_margin_pct: marginPct,
      contribution_margin: 18500, net_direct_labor_multiplier: 1.24,
    },
    budget: {
      monthly_burn_rate: cost, remaining_budget: 765000,
      months_remaining: months, budget_exhaustion_date: "2026-11-01",
      annual_run_rate: cost * 12,
    },
  };
}

/** Result whose before/after differ by the given tiny deltas. */
function resultWith(
  d: { cost?: number; months?: number; fte?: number; margin?: number },
  impact: Partial<ScenarioImpact> = {},
): ScenarioResult {
  const cost = d.cost ?? 0;
  const months = d.months ?? 0;
  const fte = d.fte ?? 0;
  const margin = d.margin ?? 0;
  return {
    operation: { action: "rate_change", project: "Alpha" },
    timestamp: "2026-01-01T00:00:00Z",
    projects_involved: ["Alpha"],
    project_name: "Alpha",
    current: state(76500, 10, 2.75, 19.5),
    projected: state(76500 + cost, 10 + months, 2.75 + fte, 19.5 + margin),
    impact: {
      cost_delta_monthly: cost, cost_delta_annual: cost * 12,
      revenue_delta_monthly: 0, revenue_delta_annual: 0,
      margin_delta_pct: margin, margin_delta_dollars_monthly: 0,
      burn_rate_delta: cost, burn_rate_delta_pct: 0,
      months_remaining_delta: months, headcount_delta: 0, fte_delta: fte,
      ...impact,
    },
    warnings: [],
  };
}

describe("generateNarrative: zero and rounds-to-zero deltas", () => {
  it("says the monthly cost is unchanged for an exact zero delta", () => {
    const n = generateNarrative(resultWith({ cost: 0 }));
    expect(n).toContain("would leave the monthly cost unchanged");
    expect(n).toContain("**Rate Change** on **Alpha**");
    expect(n).not.toContain("no change in");
    expect(n).not.toMatch(/increase of|decrease of/);
  });

  it.each([0.3, -0.2, 0.49, -0.49])("treats a %s cost delta as unchanged, not an increase of $0", (cost) => {
    const n = generateNarrative(resultWith({ cost }));
    expect(n).toContain("would leave the monthly cost unchanged");
    expect(n).not.toMatch(/increase of|decrease of/);
    expect(n).not.toMatch(/\*\*\$0\*\*/);
  });

  it("keeps increase/decrease wording for deltas that round to non-zero", () => {
    expect(generateNarrative(resultWith({ cost: 0.6 }))).toContain("monthly cost increase of **$1**");
    expect(generateNarrative(resultWith({ cost: -1234 }))).toContain("monthly cost decrease of **$1,234**");
  });

  it.each([-0.4, -0.3, -0.01, -0.0, 0, 0.3, 0.49])("never prints a signed zero dollar value for %s", (cost) => {
    const n = generateNarrative(resultWith({ cost }));
    expect(n).not.toContain("-$0");
    expect(n).not.toContain("$-0");
    expect(n).not.toContain("+$0");
    expect(n).toContain("| Monthly Cost | $76,500 | $76,500 | $0 |");
  });

  it("prints unsigned $0 for a negative sub-dollar absolute value (fmt)", () => {
    // current monthly cost of -0.3 exercises fmt() directly
    const r = resultWith({});
    r.current.labor.monthly_cost = -0.3;
    r.projected!.labor.monthly_cost = -0.3;
    const n = generateNarrative(r);
    expect(n).not.toContain("$-0");
    expect(n).not.toContain("-$0");
    expect(n).toContain("| Monthly Cost | $0 | $0 | $0 |");
  });

  it("keeps signs on non-zero dollar deltas", () => {
    const up = generateNarrative(resultWith({ cost: 1234 }));
    expect(up).toContain("+$1,234");
    const down = generateNarrative(resultWith({ cost: -1234 }));
    expect(down).toContain("-$1,234");
  });

  it.each([-0.04, -0.01, 0.04, 0])("never prints -0.0 or a signed zero for sub-0.05 deltas (%s)", (v) => {
    const n = generateNarrative(resultWith({ margin: v, months: v, fte: v }));
    expect(n).not.toContain("-0.0");
    expect(n).toMatch(/\| Margin % \| 19\.5% \| [\d.]+% \| 0\.0% \|/);
    expect(n).toMatch(/\| Months Remaining \| 10\.0 \| [\d.]+ \| 0\.0 \|/);
    expect(n).toMatch(/\| FTE \| 2\.8 \| [\d.]+ \| 0\.0 \|/);
  });

  it("keeps signs on non-zero percent, month and FTE deltas", () => {
    const n = generateNarrative(resultWith({ margin: 3.2, months: -1.5, fte: 0.5 }));
    expect(n).toContain("+3.2%");
    expect(n).toMatch(/\| Months Remaining \| 10\.0 \| 8\.5 \| -1\.5 \|/);
    expect(n).toMatch(/\| FTE \| 2\.8 \| 3\.3 \| \+0\.5 \|/);
  });

  it("omits margin and runway sentences whose value rounds to 0.0", () => {
    const n = generateNarrative(resultWith({ cost: 500, margin: 0.01, months: -0.04 }));
    expect(n).toContain("monthly cost increase of **$500**");
    expect(n).not.toContain("Margin would");
    expect(n).not.toContain("Budget runway would");
  });

  it("still reports margin and runway sentences when they round to non-zero", () => {
    const n = generateNarrative(resultWith({ cost: 500, margin: -0.06, months: 0.06 }));
    expect(n).toContain("Margin would decrease by **0.1%** percentage points.");
    expect(n).toContain("Budget runway would extend by **0.1 months**.");
  });
});
