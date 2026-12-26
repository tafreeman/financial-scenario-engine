/**
 * Rules that must hold for every scenario, checked on generated portfolios.
 *
 * A failure prints a seed, a path and the smallest failing input. Pass the seed
 * and path as the second argument of fc.assert to replay it. Always await
 * fc.assert: it is asynchronous, and an unawaited failure is not this test's.
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  executeScenario,
  type LaborCategory,
  type PortfolioSnapshot,
  type ProjectSnapshot,
  type ScenarioOperation,
  type StaffingRecord,
} from "../index.js";

const PINNED = new Date("2026-01-15T00:00:00.000Z");

// Roles and people are matched by substring, so no name here contains another.
const ROLES = ["Senior Developer", "Project Manager", "Business Analyst", "QA Engineer"];

const dollars = (min: number, max: number) =>
  fc.integer({ min: min * 100, max: max * 100 }).map(cents => cents / 100);

const rateCard: fc.Arbitrary<LaborCategory[]> = fc.tuple(
  ...ROLES.map((name, i) =>
    fc.record({ id: fc.constant(i + 1), name: fc.constant(name), bill_rate: dollars(20, 500), cost_rate: dollars(20, 500) })
  )
);

interface Seat {
  role: number; // index into the rate card
  hours: number;
}

const seat: fc.Arbitrary<Seat> = fc.record({
  role: fc.nat({ max: ROLES.length - 1 }),
  hours: fc.integer({ min: 4, max: 240 }).map(quarters => quarters / 4),
});

const finances = fc.record({
  total_budget: dollars(0, 10_000_000),
  spent_to_date: dollars(0, 10_000_000),
});

/** A portfolio with one project per name, staffed at rate-card rates. */
function portfolioOf(
  names: string[],
  seats: Seat[][],
  card: LaborCategory[],
  money = { total_budget: 1_000_000, spent_to_date: 100_000 }
): PortfolioSnapshot {
  let nextId = 1;
  const projects = names.map((name, p): ProjectSnapshot => ({
    id: p + 1, name, ...money,
    start_date: "2025-10-01", end_date: "2026-09-30", status: "active",
    staffing: (seats[p] ?? []).map((s): StaffingRecord => {
      const category = card[s.role]!;
      const id = nextId++;
      return {
        id, project_id: p + 1, project_name: name,
        labor_category_id: category.id, labor_category: category.name,
        person_name: `Person ${String(id).padStart(3, "0")}`,
        hours_per_week: s.hours, bill_rate: category.bill_rate, cost_rate: category.cost_rate, is_active: 1,
      };
    }),
  }));
  return { projects, labor_categories: card };
}

describe("a change that changes nothing", () => {
  const oneProject = fc
    .tuple(fc.array(seat, { minLength: 1, maxLength: 8 }), rateCard, finances)
    .map(([seats, card, money]) => portfolioOf(["Project Alpha"], [seats], card, money));

  /** Operations that restate what the project already has. */
  const restatements: Record<string, (project: ProjectSnapshot) => ScenarioOperation> = {
    "the same rates": p => ({
      action: "rate_change",
      rate_changes: p.staffing.map(s => ({ role: s.labor_category, new_bill_rate: s.bill_rate, new_cost_rate: s.cost_rate })),
    }),
    "the same hours": p => ({
      action: "hours_change",
      hours_changes: p.staffing.map(s => ({ person_name: s.person_name!, new_hours_per_week: s.hours_per_week })),
    }),
    "the same end date": p => ({ action: "timeline_extension", new_end_date: p.end_date }),
  };

  it.each(Object.keys(restatements))("returns the baseline for %s", async name => {
    await fc.assert(
      fc.property(oneProject, portfolio => {
        const project = portfolio.projects[0]!;
        const result = executeScenario({ project: project.name, ...restatements[name]!(project) }, portfolio, PINNED);

        expect(result.projected).toEqual(result.current);
        for (const delta of Object.values(result.impact!)) expect(delta).toBe(0);
      })
    );
  });

  it("returns the baseline when one person is swapped for the same role and hours", async () => {
    await fc.assert(
      fc.property(oneProject, portfolio => {
        const project = portfolio.projects[0]!;
        // Removal starts at the end of the list, so this is who leaves.
        const { labor_category: role, hours_per_week } = project.staffing.at(-1)!;
        const result = executeScenario(
          {
            action: "swap", project: project.name,
            remove: [{ role, count: 1 }], add: [{ role, count: 1, hours_per_week }],
          },
          portfolio,
          PINNED
        );

        expect(result.projected).toEqual(result.current);
      })
    );
  });
});

describe("moving staff between projects", () => {
  it("keeps the portfolio's headcount", async () => {
    const source = "Project Alpha", destination = "Project Zeta", bystander = "Project Sigma";
    const staffed = fc.array(seat, { maxLength: 6 });

    await fc.assert(
      fc.property(
        fc.array(seat, { minLength: 1, maxLength: 6 }), staffed, staffed, rateCard, fc.nat(), fc.nat(),
        (from, to, others, card, whichRole, howMany) => {
          const portfolio = portfolioOf([source, destination, bystander], [from, to, others], card);
          // Move between one and all of the people the source has in one role.
          const role = from[whichRole % from.length]!.role;
          const count = 1 + (howMany % from.filter(s => s.role === role).length);
          const spec = [{ role: ROLES[role]!, count }];

          const [move, after] = executeScenario(
            {
              action: "what_if_composite",
              sub_operations: [
                { action: "reallocation", projects: [source, destination], remove: spec, add: spec },
                { action: "burn_rate_check" }, // the whole portfolio, after the move
              ],
            },
            portfolio,
            PINNED
          ).sub_results!;

          expect(move!.sub_results!.map(r => r.projected!.labor.headcount)).toEqual([from.length - count, to.length + count]);
          expect(after!.current.labor.headcount).toBe(from.length + to.length + others.length);
        }
      )
    );
  });
});

describe("staff stay with the project that is named", () => {
  // Few words, so names often share some of them: "Project Alpha", "Alpha Phase", "Project Zeta".
  const projectName = fc
    .array(fc.constantFrom("Project", "Alpha", "Zeta", "Phase"), { minLength: 1, maxLength: 3 })
    .map(words => words.join(" "));

  it("never counts another project's staff, whatever words the names share", async () => {
    await fc.assert(
      fc.property(
        fc.uniqueArray(projectName, { minLength: 1, maxLength: 4 }),
        fc.array(projectName, { minLength: 1, maxLength: 4 }),
        rateCard,
        (names, asked, card) => {
          // 1, 2, 4 and 8 people, so a mix-up always changes the count.
          const headcount = new Map(names.map((name, i) => [name, 2 ** i]));
          const seats = names.map((_, i) => Array.from({ length: 2 ** i }, () => ({ role: 0, hours: 40 })));

          const result = executeScenario(
            {
              action: "what_if_composite",
              sub_operations: asked.map(project => ({ action: "add", project, add: [{ role: ROLES[0]!, count: 1 }] })),
            },
            portfolioOf(names, seats, card),
            PINNED
          );

          for (const [i, sub] of result.sub_results!.entries()) {
            const used = sub.project_name!;
            // An exact name wins. A shorter name may stand for a project that has all its words.
            if (names.includes(asked[i]!)) expect(used).toBe(asked[i]);
            expect(used.split(" ")).toEqual(expect.arrayContaining(asked[i]!.split(" ")));

            // A project the portfolio doesn't have starts with nobody.
            const before = headcount.get(used) ?? 0;
            expect(sub.current.labor.headcount).toBe(before);
            expect(sub.projected!.labor.headcount).toBe(before + 1);
            headcount.set(used, before + 1);
          }
        }
      )
    );
  });
});
