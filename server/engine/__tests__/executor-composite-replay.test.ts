/**
 * What a composite carries from one sub-operation to the next for the two
 * non-staffing mutations: timeline_extension (replayed as the project's new
 * end_date) and recurring unexpected costs (not representable in
 * PortfolioSnapshot, so the composite warns instead of silently dropping them).
 */

import { describe, it, expect } from "vitest";
import { executeScenario } from "../executor.js";
import type {
  LaborCategory,
  PortfolioSnapshot,
  ProjectSnapshot,
  ScenarioOperation,
  StaffingRecord,
} from "../types.js";

const labor_categories: LaborCategory[] = [
  { id: 2, name: "Senior Developer", bill_rate: 245, cost_rate: 185 },
  { id: 3, name: "Mid-level Developer", bill_rate: 185, cost_rate: 135 },
];

function staff(id: number, catId: number, person: string): StaffingRecord {
  const cat = labor_categories.find(c => c.id === catId)!;
  return {
    id, project_id: 1, project_name: "Project Alpha", labor_category_id: catId,
    labor_category: cat.name, person_name: person, hours_per_week: 40,
    bill_rate: cat.bill_rate, cost_rate: cat.cost_rate, is_active: 1,
  };
}

const alpha: ProjectSnapshot = {
  id: 1, name: "Project Alpha", total_budget: 1_250_000, spent_to_date: 485_000,
  start_date: "2025-10-01", end_date: "2026-09-30", status: "active",
  staffing: [staff(1, 2, "J. Smith"), staff(2, 3, "K. Chen")],
};
const portfolio: PortfolioSnapshot = { projects: [alpha], labor_categories };
const PINNED = new Date("2026-04-15T12:00:00.000Z");

const run = (op: ScenarioOperation, p: PortfolioSnapshot = portfolio) =>
  executeScenario(op, p, PINNED);
const withEndDate = (end_date: string): PortfolioSnapshot =>
  ({ ...portfolio, projects: [{ ...alpha, end_date }] });
const composite = (...sub_operations: ScenarioOperation[]) =>
  run({ action: "what_if_composite", project: "Alpha", sub_operations });

const evm: ScenarioOperation = { action: "evm_analysis", project: "Alpha" };

describe("composite: timeline_extension carries the new end date forward", () => {
  it("a later EVM sub-op plans against the extended end date (new_end_date)", () => {
    const result = composite(
      { action: "timeline_extension", project: "Alpha", new_end_date: "2027-03-31" },
      evm,
    );
    const extended = run(evm, withEndDate("2027-03-31"));
    const original = run(evm);

    expect(extended.evm!.pv).not.toBeCloseTo(original.evm!.pv, 0);
    expect(result.sub_results![1]!.evm).toEqual(extended.evm);
  });

  it("a later EVM sub-op plans against the extended end date (extension_months)", () => {
    const result = composite(
      { action: "timeline_extension", project: "Alpha", extension_months: 6 },
      evm,
    );
    expect(result.sub_results![1]!.evm).toEqual(run(evm, withEndDate("2027-03-30")).evm);
  });

  it("two extensions in a row add up", () => {
    const result = composite(
      { action: "timeline_extension", project: "Alpha", extension_months: 3 },
      { action: "timeline_extension", project: "Alpha", extension_months: 3 },
      evm,
    );
    expect(result.sub_results![2]!.evm).toEqual(run(evm, withEndDate("2027-03-30")).evm);
  });

  it("an end date that is not later leaves the end date alone, as its warning says", () => {
    const result = composite(
      { action: "timeline_extension", project: "Alpha", new_end_date: "2026-06-30" },
      evm,
    );
    expect(result.warnings.some(w => w.includes("the timeline was not extended"))).toBe(true);
    expect(result.sub_results![1]!.evm).toEqual(run(evm).evm);
  });
});

describe("composite: recurring costs are flagged, not silently dropped", () => {
  const recurring: ScenarioOperation = {
    action: "unexpected_cost", project: "Alpha",
    additional_costs: [{ description: "Support", amount: 5_000, is_recurring: true, frequency_months: 1 }],
  };
  const burn: ScenarioOperation = { action: "burn_rate_check", project: "Alpha" };
  const recurringWarning = (warnings: string[]) =>
    warnings.filter(w => w.includes("recurring costs that later sub-operations do not include"));

  it("warns when a recurring cost is followed by a burn check that cannot see it", () => {
    const result = composite(recurring, burn);

    // The limitation itself: the later sub-op's burn excludes the $5,000/month.
    expect(result.sub_results![1]!.current.budget.monthly_burn_rate).toBeCloseTo(
      run(burn).current.budget.monthly_burn_rate, 6
    );
    const warned = recurringWarning(result.warnings);
    expect(warned).toHaveLength(1);
    expect(warned[0]).toContain("Sub-operation 1");
    expect(warned[0]).toContain("$5000/month");
  });

  it("still warns when the cost mixes one-time and recurring amounts", () => {
    const mixed: ScenarioOperation = {
      action: "unexpected_cost", project: "Alpha",
      additional_costs: [
        { description: "Licence", amount: 20_000, is_recurring: false },
        { description: "Hosting", amount: 6_000, is_recurring: true, frequency_months: 3 },
      ],
    };
    const warned = recurringWarning(composite(mixed, burn).warnings);
    expect(warned).toHaveLength(1);
    expect(warned[0]).toContain("$2000/month");
  });

  it("does not warn when the recurring cost is the last sub-op", () => {
    expect(recurringWarning(composite(burn, recurring).warnings)).toHaveLength(0);
  });

  it("does not warn for a one-time cost, which is carried forward", () => {
    const oneTime: ScenarioOperation = {
      action: "unexpected_cost", project: "Alpha",
      additional_costs: [{ description: "Licence", amount: 20_000, is_recurring: false }],
    };
    expect(recurringWarning(composite(oneTime, burn).warnings)).toHaveLength(0);
  });

  it("warns for a recurring cost on an unknown project, which now runs as a new project", () => {
    const unknown: ScenarioOperation = { ...recurring, project: "Zeta" };
    expect(recurringWarning(composite(unknown, burn).warnings)).toHaveLength(1);
  });
});
