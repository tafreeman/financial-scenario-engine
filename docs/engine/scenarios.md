# Scenarios

`scenarios.ts` has the functions that change a staffing list and the ones that work out the before and after difference. Every mutation returns a new array, so your input is never touched.

::: warning Unmatched roles are reported
Roles and people already on a project are matched by case-insensitive substring, so an abbreviation such as "Sr Dev" does not match when you remove staff or change a rate. Roles in `add[]` are looked up on the rate card with the looser rules in [Matching](./matching). If an entry names someone the roster doesn't have, nothing changes and the impact is all zeros, which looks like "this change is free".

To prevent that, each mutation takes an optional trailing `warnings` array and adds a message naming what it couldn't match. `executeScenario()` passes the result's `warnings` in, while `mergeProjectedState()`, which replays a composite's sub-operations, doesn't, because the sub-result already carries them.
:::

## Staffing mutations

These apply a what-if change to a staffing list and return the changed copy, after which you run the labor and margin calculations on both lists and compare the results with `calcScenarioImpact`.

| Function | What it does |
|----------|--------------|
| `applyRemove(staffing, remove[], warnings?)` | Removes `count` people matching `role` (and `person_name`, if given). Takes from the end of the list. Warns if none match, or if fewer than `count` do. |
| `applyAdd(staffing, categories, add[], projectId?, projectName?, warnings?)` | Adds `count` people per entry, with the rates from the matching rate-card category. `hours_per_week` defaults to 40. Warns if the role isn't on the rate card. |
| `applySwap(staffing, categories, remove[], add[], projectId?, projectName?, warnings?)` | `applyRemove`, then `applyAdd`. |
| `applyRateChange(staffing, rate_changes[], warnings?)` | Sets `new_bill_rate` and/or `new_cost_rate` on every record whose category matches `role`. |
| `applyHoursChange(staffing, hours_changes[], warnings?)` | Sets `new_hours_per_week` on every record whose person matches `person_name`. |

If several entries hit one record, they apply in order and later entries win per field, and you get a warning when that happens.

```typescript
import { applySwap } from "./engine/index.js";

const updated = applySwap(
  staffing,
  categories,
  [{ role: "Senior Developer", count: 1 }],
  [{ role: "Mid-level Developer", count: 2 }]
);
```

New people get `person_name: null`, because the request names a role and not an individual.

## `calcScenarioImpact(before, after)`

This is the number a reader cares about, what the change costs or earns, and it comes from subtracting the before state from the after state. Both arguments are `{ labor, margin, budget }`, and the returned `ScenarioImpact` holds each field as after minus before (`burn_rate_delta_pct` is a percent of the before burn).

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

The `months_remaining_delta` field is left out of that output because it depends on the budget and the as-of date.

## Timeline and cost impact

These two cover changes that aren't staffing, namely running longer or paying for something unplanned, and both answer whether the budget still holds.

**`calcTimelineExtensionImpact(project, monthlyBurn, extensionMonths?, newEndDate?, asOfDate?)`** returns `new_end_date`, `additional_months`, `additional_cost`, `new_total_projected` and `budget_gap`.

- `extensionMonths` adds that many calendar months to the current end date; otherwise `newEndDate` is used, and months are measured at 30.4375 days each.
- With neither (or an unparseable `newEndDate`), it returns zero months and no cost.
- `new_total_projected` is spent-to-date plus burn for the time from `asOfDate` to the new end, and `budget_gap` is that figure minus the total budget.

**`calcUnexpectedCostImpact(project, monthlyBurn, costs[])`** returns `total_one_time`, `total_recurring_monthly`, `impact_on_remaining` and `new_months_remaining`.

- One-time costs come off the remaining budget.
- A recurring cost adds `amount / frequency_months` to the monthly burn, and `frequency_months` defaults to 1.

## In a composite

`what_if_composite` runs its sub-operations in order, and each one starts from the state the earlier ones left behind. `mergeProjectedState()` in `executor.ts` replays each mutation onto the portfolio before the next sub-operation runs:

- Staffing changes (`swap`, `add`, `remove`, `rate_change`, `hours_change`) and `reallocation` change the roster.
- A one-time unexpected cost raises `spent_to_date`.
- A timeline extension moves `end_date`, so a later `evm_analysis` plans against the new date and a second extension starts from it. An extension whose new end date isn't later than the current one changes nothing.

::: warning Recurring costs don't carry forward
A recurring cost raises monthly burn, but burn is worked out from staffing, and `PortfolioSnapshot` has nowhere to hold a non-labor monthly cost. Sub-operations after a recurring cost therefore leave it out of their burn, runway and projected figures, and so does the composite's After state when such a sub-operation follows it. The composite's summed impact still includes the cost. When a recurring cost isn't the last sub-operation, the composite adds a warning that names it and its monthly amount.
:::
