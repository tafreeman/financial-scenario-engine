import {
  DAYS_PER_MONTH,
  MONTHS_PER_YEAR,
  safeDivide,
  type Project,
  type BudgetMetrics,
} from "./types.js";

// ─── Core Budget Calculations ────────────────────────────────────────────────

/** total_budget - spent_to_date */
export function calcRemainingBudget(totalBudget: number, spentToDate: number): number {
  return totalBudget - spentToDate;
}

/** remaining_budget / monthly_burn */
export function calcMonthsRemaining(remainingBudget: number, monthlyBurn: number): number {
  return safeDivide(remainingBudget, monthlyBurn);
}

/** Add months_remaining to a reference date, return ISO date string */
export function calcExhaustionDate(monthsRemaining: number, fromDate?: Date): string {
  const base = fromDate ?? new Date();
  if (monthsRemaining <= 0 || !Number.isFinite(monthsRemaining)) {
    return monthsRemaining <= 0 ? "exhausted" : "N/A";
  }
  const wholeMonths = Math.floor(monthsRemaining);
  const fractionalDays = (monthsRemaining - wholeMonths) * DAYS_PER_MONTH;
  const exhaustion = new Date(base);
  // UTC, not local: the result is written back in UTC below.
  exhaustion.setUTCMonth(exhaustion.getUTCMonth() + wholeMonths);
  exhaustion.setUTCDate(exhaustion.getUTCDate() + Math.round(fractionalDays));
  // A runway past the year 275760 overflows Date, and toISOString() would throw.
  if (Number.isNaN(exhaustion.getTime())) return "N/A";
  return exhaustion.toISOString().split("T")[0] ?? exhaustion.toISOString().slice(0, 10);
}

// ─── Variance ────────────────────────────────────────────────────────────────

/** planned_spend - actual_spend (positive = under budget) */
export function calcBudgetVariance(plannedSpend: number, actualSpend: number): number {
  return plannedSpend - actualSpend;
}

/** (planned - actual) / planned × 100 */
export function calcBudgetVariancePct(plannedSpend: number, actualSpend: number): number {
  return safeDivide((plannedSpend - actualSpend), plannedSpend) * 100;
}

// ─── Run Rate ────────────────────────────────────────────────────────────────

/** monthly_burn × 12 */
export function calcAnnualRunRate(monthlyBurn: number): number {
  return monthlyBurn * MONTHS_PER_YEAR;
}

/** (after_burn - before_burn) */
export function calcBurnRateDelta(beforeBurn: number, afterBurn: number): number {
  return afterBurn - beforeBurn;
}

/** (after_burn - before_burn) / before_burn × 100 */
export function calcBurnRateDeltaPct(beforeBurn: number, afterBurn: number): number {
  return safeDivide((afterBurn - beforeBurn), beforeBurn) * 100;
}

// ─── Full Budget Metrics ─────────────────────────────────────────────────────

/**
 * Assemble complete budget metrics from project data + current burn rate.
 *
 * @param asOf - Reference date for computing the exhaustion date.  Defaults to
 *   the current wall-clock time when omitted.  Pass an explicit date in tests
 *   and batch runs to make `budget_exhaustion_date` deterministic.
 */
export function calcBudgetMetrics(project: Project, monthlyBurn: number, asOf?: Date): BudgetMetrics {
  const remaining = calcRemainingBudget(project.total_budget, project.spent_to_date);
  const monthsLeft = calcMonthsRemaining(remaining, monthlyBurn);

  return {
    monthly_burn_rate: monthlyBurn,
    remaining_budget: remaining,
    months_remaining: monthsLeft,
    budget_exhaustion_date: calcExhaustionDate(monthsLeft, asOf),
    annual_run_rate: calcAnnualRunRate(monthlyBurn),
  };
}
