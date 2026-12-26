# Budget

`budget.ts` calculates the remaining budget, the runway in months at the current burn rate, and the projected exhaustion date.

## `calcBudgetMetrics(project, monthlyBurn, asOf?)`

Takes a `Project`, the monthly burn and an optional `asOf` date, and returns `BudgetMetrics`. The `asOf` date is "today" for the exhaustion date and defaults to the current time, so pass it whenever you need reproducible results.

```typescript
import { calcBudgetMetrics } from "./engine/index.js";

// project: total_budget 1,250,000, spent_to_date 450,000
calcBudgetMetrics(project, 62500, new Date("2026-06-01T00:00:00Z"));
// → {
//   monthly_burn_rate: 62500,
//   remaining_budget: 800000,
//   months_remaining: 12.8,
//   budget_exhaustion_date: "2027-06-25",
//   annual_run_rate: 750000
// }
```

## Formulas

Burn is the monthly cost of running the project, so dividing remaining budget by it gives the runway in months, and adding that runway to the as-of date gives the exhaustion date.

| Field | Formula |
|-------|---------|
| `remaining_budget` | `total_budget − spent_to_date` |
| `months_remaining` | `remaining_budget / monthly_burn_rate` (0 if burn is 0) |
| `budget_exhaustion_date` | `asOf` plus the whole months, plus the fractional month × 30.4375 days (rounded) |
| `annual_run_rate` | `monthly_burn_rate × 12` |

`budget_exhaustion_date` is an ISO date string, with two exceptions: `"exhausted"` when `months_remaining` is 0 or less (including zero burn, since `safeDivide` returns 0), and `"N/A"` when it is not finite or so long that the date is past the year 275760, the last one a JavaScript `Date` can hold.

## Other functions

`calcBudgetMetrics` is built from these functions, so you can call them directly when you only need an individual metric, such as the variance against a plan.

| Function | Returns |
|----------|---------|
| `calcRemainingBudget(totalBudget, spentToDate)` | `totalBudget − spentToDate` (two numbers, not a project) |
| `calcMonthsRemaining(remainingBudget, monthlyBurn)` | `remainingBudget / monthlyBurn` |
| `calcExhaustionDate(monthsRemaining, fromDate?)` | ISO date, `"exhausted"` or `"N/A"` |
| `calcBudgetVariance(planned, actual)` | `planned − actual` (positive = under budget) |
| `calcBudgetVariancePct(planned, actual)` | `(planned − actual) / planned × 100` |
| `calcAnnualRunRate(monthlyBurn)` | `monthlyBurn × 12` |
| `calcBurnRateDelta(before, after)` | `after − before` |
| `calcBurnRateDeltaPct(before, after)` | `(after − before) / before × 100` |
