# Scenarios

`scenarios.ts` has the functions that change a staffing list and the ones that work out the before/after difference. Every mutation returns a new array. Your input isn't touched.

::: warning Unmatched roles are reported
Roles and people are matched by case-insensitive substring. `add[]` also checks the rate card. If an entry names someone the roster doesn't have, nothing changes and the impact is all zeros, which looks like "this change is free".

So each mutation takes an optional trailing `warnings` array and adds a message naming what it couldn't match. `executeScenario()` passes the result's `warnings` in. `mergeProjectedState()`, which replays a composite's sub-operations, doesn't, because the sub-result already carries them.
:::

## Staffing mutations

These apply a what-if change to a staffing list and return the changed copy. You then run the labor and margin calculations on both lists and compare them with `calcScenarioImpact`.

| Function | What it does |
|----------|--------------|
| `applyRemove(staffing, remove[], warnings?)` | Removes `count` people matching `role` (and `person_name`, if given). Takes from the end of the list. Warns if none match, or if fewer than `count` do. |
| `applyAdd(staffing, categories, add[], projectId?, projectName?, warnings?)` | Adds `count` people per entry, with the rates from the matching rate-card category. `hours_per_week` defaults to 40. Warns if the role isn't on the rate card. |
| `applySwap(staffing, categories, remove[], add[], projectId?, projectName?, warnings?)` | `applyRemove`, then `applyAdd`. |
| `applyRateChange(staffing, rate_changes[], warnings?)` | Sets `new_bill_rate` and/or `new_cost_rate` on every record whose category matches `role`. |
| `applyHoursChange(staffing, hours_changes[], warnings?)` | Sets `new_hours_per_week` on every record whose person matches `person_name`. |

If several entries hit one record, they apply in order and later entries win per field. You get a warning when that happens.

```typescript
import { applySwap } from "./engine/index.js";

const updated = applySwap(
  staffing,
  categories,
  [{ role: "Senior Developer", count: 1 }],
  [{ role: "Mid-level Developer", count: 2 }]
);
```

New people get `person_name: null`.

## `calcScenarioImpact(before, after)`

This is the number a reader cares about: what the change costs or earns. It subtracts the before state from the after state.

Both arguments are `{ labor, margin, budget }`. Returns a `ScenarioImpact`, each field being after minus before (`burn_rate_delta_pct` is a percent of the before burn).

For the three-person project on the Labor page, swapping one Senior Developer for two Mid-level Developers gives:

```typescript
// → {
//   cost_delta_monthly: 16466.67,   revenue_delta_monthly: 23400,
//   margin_delta_pct: 0.56,         margin_delta_dollars_monthly: 6933.33,
//   burn_rate_delta: 16466.67,      burn_rate_delta_pct: 27.14,
//   headcount_delta: 1,             fte_delta: 1,
//   ...
// }
```

`months_remaining_delta` depends on the budget and the as-of date.

## Timeline and cost impact

These two cover changes that aren't staffing: running longer, or paying for something unplanned. Both answer whether the budget still holds.

**`calcTimelineExtensionImpact(project, monthlyBurn, extensionMonths?, newEndDate?, asOfDate?)`** returns `new_end_date`, `additional_months`, `additional_cost`, `new_total_projected` and `budget_gap`.

- `extensionMonths` adds that many calendar months to the current end date. Otherwise `newEndDate` is used, and months are measured at 30.4375 days each.
- With neither (or an unparseable `newEndDate`), it returns zero months and no cost.
- `new_total_projected` is spent-to-date plus burn for the time from `asOfDate` to the new end. `budget_gap` is that minus the total budget.

**`calcUnexpectedCostImpact(project, monthlyBurn, costs[])`** returns `total_one_time`, `total_recurring_monthly`, `impact_on_remaining` and `new_months_remaining`.

- One-time costs come off the remaining budget.
- A recurring cost adds `amount / frequency_months` to the monthly burn. `frequency_months` defaults to 1.
