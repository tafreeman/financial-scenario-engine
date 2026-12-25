/**
 * Project name resolution: a name the portfolio doesn't have must be modelled
 * as a new project, never resolved to another project that shares a word.
 */

import { describe, it, expect } from "vitest";
import { executeScenario, resolveProject } from "../executor.js";
import type { LaborCategory, PortfolioSnapshot, ProjectSnapshot } from "../types.js";

const PINNED = new Date("2026-01-15T00:00:00.000Z");

const labor_categories: LaborCategory[] = [
  { id: 1, name: "Senior Developer", bill_rate: 245, cost_rate: 185 },
];

function project(id: number, name: string): ProjectSnapshot {
  return {
    id, name, total_budget: 1_000_000, spent_to_date: 100_000,
    start_date: "2025-10-01", end_date: "2026-09-30", status: "active", staffing: [],
  };
}

function portfolioOf(...names: string[]): PortfolioSnapshot {
  return { projects: names.map((name, i) => project(i + 1, name)), labor_categories };
}

describe("resolveProject", () => {
  const portfolio = portfolioOf("Project Zeta", "Project Alpha");

  it.each(["Project Omega", "Omega project", "Project Alpha Phase 2", "Alph", "Project", ""])(
    "does not resolve %j to a project that only partly matches",
    name => {
      expect(resolveProject(name, portfolio)).toBeNull();
    }
  );

  it.each(["Project Alpha", "  project alpha ", "Alpha", "alpha project", "Project-Alpha"])(
    "resolves %j to Project Alpha",
    name => {
      expect(resolveProject(name, portfolio)?.name).toBe("Project Alpha");
    }
  );

  it.each([
    ["C#", "C++"],
    ["Phase 1", "Phase 1.2"],
  ])("does not resolve %j to %j, which differs only by a symbol", (name, other) => {
    expect(resolveProject(name, portfolioOf(other))).toBeNull();
  });

  it("does not pick one of two projects that both carry the short name", () => {
    expect(resolveProject("Alpha", portfolioOf("Project Alpha", "Alpha Migration"))).toBeNull();
  });

  it("prefers the exact name over another project that contains it", () => {
    const both = portfolioOf("Project Alpha Phase 2", "Project Alpha");
    expect(resolveProject("Project Alpha", both)?.name).toBe("Project Alpha");
  });
});

describe("costs land on the project the operation names", () => {
  const zetaOnly = portfolioOf("Project Zeta");

  it("charges a missing project's cost to a new project, not to the look-alike", () => {
    const result = executeScenario(
      {
        action: "unexpected_cost",
        project: "Project Omega",
        additional_costs: [{ description: "License", amount: 50_000, is_recurring: false }],
      },
      zetaOnly,
      PINNED
    );

    expect(result.project_name).toBe("Project Omega");
    expect(result.projects_involved).toEqual(["Project Omega"]);
    expect(result.projected?.budget.remaining_budget).toBe(-50_000);
    expect(result.warnings).toContain(
      'No project named "Project Omega" in the portfolio, so this models it as a new project with no budget, spend or staff.'
    );
  });

  it.each([
    ["Alpha", "Alpha Migration"],
    ["Alpha Migration", "Alpha"],
  ])("keeps a short name on its project when a composite charges %j then %j", (first, second) => {
    const cost = [{ description: "License", amount: 50_000, is_recurring: false }];
    const result = executeScenario(
      {
        action: "what_if_composite",
        sub_operations: [
          { action: "unexpected_cost", project: first, additional_costs: cost },
          { action: "unexpected_cost", project: second, additional_costs: cost },
        ],
      },
      portfolioOf("Project Alpha"),
      PINNED
    );

    expect([...result.projects_involved].sort()).toEqual(["Alpha Migration", "Project Alpha"]);
  });

  it.each([
    ["Project Omega", "Omega"],
    ["Omega", "Project Omega"],
  ])("models %j then %j as one new project when no real project has the name", (first, second) => {
    const addOne = [{ role: "Senior Developer", count: 1 }];
    const result = executeScenario(
      {
        action: "what_if_composite",
        sub_operations: [
          { action: "add", project: first, add: addOne },
          { action: "add", project: second, add: addOne },
        ],
      },
      zetaOnly,
      PINNED
    );

    expect(result.projects_involved).toEqual(["Project Omega"]);
    expect(result.sub_results?.map(r => r.projected?.labor.headcount)).toEqual([1, 2]);
  });

  it("still resolves a new project's name when it ends in a space and other new names contain it", () => {
    const addOne = [{ role: "Senior Developer", count: 1 }];
    const result = executeScenario(
      {
        action: "what_if_composite",
        sub_operations: ["Omega ", "Omega Migration", "Project Omega"].map(project => ({
          action: "add" as const, project, add: addOne,
        })),
      },
      zetaOnly,
      PINNED
    );

    expect(result.sub_results?.map(r => r.error)).toEqual([undefined, undefined, undefined]);
  });

  it("keeps two missing projects apart within one composite", () => {
    const addOne = [{ role: "Senior Developer", count: 1 }];
    const result = executeScenario(
      {
        action: "what_if_composite",
        sub_operations: [
          { action: "add", project: "Project Sigma", add: addOne },
          { action: "add", project: "Project Omega", add: addOne },
        ],
      },
      zetaOnly,
      PINNED
    );

    expect(result.projects_involved).toEqual(["Project Sigma", "Project Omega"]);
    expect(result.sub_results?.map(r => r.projected?.labor.headcount)).toEqual([1, 1]);
  });
});
