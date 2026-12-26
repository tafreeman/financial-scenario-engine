# Types & Constants

`server/engine/types.ts` defines the interfaces and constants the engine, the routes and the client share. Change an interface there and you can break all three, so check the tests and `client/src/api.ts` when you do.

This page covers what it takes to call the engine (the inputs, the return values and the constants), while the source holds the full field lists.

## Constants

| Name | Value | Meaning |
|------|-------|---------|
| `WEEKS_PER_MONTH` | `52 / 12` (about 4.3333) | Weeks in an average month |
| `DAYS_PER_MONTH` | `365.25 / 12` (about 30.4375) | Days in an average month |
| `HOURS_PER_YEAR` | `2080` | 52 weeks × 40 hours |
| `WEEKS_PER_YEAR` | `52` | |
| `MONTHS_PER_YEAR` | `12` | |

## Rounding

The engine never rounds, so every figure keeps full floating-point precision, and `roundDollars(n)` (2 decimals) and `roundPct(n)` (1 decimal) exist for callers that want to round for display.

## `safeDivide(numerator, denominator, fallback = 0)`

Returns `fallback` when the denominator is 0 or not finite, or when the division itself produces a result that isn't finite, which keeps `Infinity` and `NaN` out of every calculation that follows.

```typescript
safeDivide(100, 0);     // → 0
safeDivide(100, 0, -1); // → -1
safeDivide(100, 4);     // → 25
```

## Input types

These mirror database rows, and `loadPortfolioSnapshot()` in `server/loaders.ts` builds them, so the engine itself never has to query anything.

| Type | Fields | Notes |
|------|--------|-------|
| `LaborCategory` | `id`, `name`, `bill_rate`, `cost_rate` | One rate-card row. Rates are $/hr. |
| `StaffingRecord` | `id`, `project_id`, `project_name`, `labor_category_id`, `labor_category`, `person_name` (nullable), `hours_per_week`, `bill_rate`, `cost_rate`, `is_active` (0 or 1) | One person on one project |
| `Project` | `id`, `name`, `total_budget`, `spent_to_date`, `start_date`, `end_date`, `status`, `percent_complete?` | Dates are strings. `percent_complete` (0–100) feeds EV; see [EVM](./evm). |
| `ProjectSnapshot` | `Project` + `staffing: StaffingRecord[]` | |
| `PortfolioSnapshot` | `projects: ProjectSnapshot[]`, `labor_categories: LaborCategory[]` | What `executeScenario` takes |

## `ScenarioOperation`

A `ScenarioOperation` is how a request reaches the engine. The LLM turns a sentence like "swap a senior dev for two mid-levels on Alpha" into this structured form, which `scenarioOperationSchema` in `validation.ts` checks. The engine never sees the original sentence.

`action` is one of: `swap`, `add`, `remove`, `rate_change`, `hours_change`, `timeline_extension`, `unexpected_cost`, `reallocation`, `burn_rate_check`, `margin_analysis`, `evm_analysis`, `what_if_composite`.

| Field | Type |
|-------|------|
| `project`, `projects` | `string`, `string[]` |
| `remove` | `{ role, count, person_name? }[]` |
| `add` | `{ role, count, hours_per_week? }[]` |
| `rate_changes` | `{ role, new_bill_rate?, new_cost_rate? }[]` |
| `hours_changes` | `{ person_name, new_hours_per_week }[]` |
| `new_end_date`, `extension_months` | `string` (YYYY-MM-DD), `number` |
| `additional_costs` | `{ description, amount, is_recurring, frequency_months? }[]` |
| `sub_operations` | `ScenarioOperation[]` |
| `_fallback`, `_fallback_reason` | Set when intent parsing fell back to a default action |

## Result types

Each calculation module returns one of these types, and `ScenarioResult` collects them into a single object for the caller.

| Type | Fields |
|------|--------|
| `LaborMetrics` | `monthly_cost`, `monthly_revenue`, `annual_cost`, `annual_revenue`, `blended_cost_rate`, `blended_bill_rate`, `fte_count`, `headcount` |
| `MarginMetrics` | `margin_pct`, `margin_dollars_monthly`, `margin_dollars_annual`, `gross_margin_pct`, `contribution_margin`, `net_direct_labor_multiplier` |
| `BudgetMetrics` | `monthly_burn_rate`, `remaining_budget`, `months_remaining`, `budget_exhaustion_date`, `annual_run_rate` |
| `EvmMetrics` | `bac`, `ac`, `pv`, `ev`, `cpi`, `spi`, `cv`, `sv`, `eac_typical`, `eac_atypical`, `eac_mixed`, `etc`, `vac`, `tcpi` |
| `UtilizationMetrics` | `utilization_rate`, `effective_bill_rate`, `revenue_per_employee`, `break_even_utilization` |
| `ScenarioImpact` | Deltas for cost, revenue, margin, burn, months remaining, headcount and FTE. See [Scenarios](./scenarios). |
| `ProjectSummary` | `name`, `monthly_burn`, `margin_pct`, `months_remaining` |

Three things to watch:

- `EvmMetrics.cpi`, `spi` and `tcpi` are `number | null`, where `null` means the denominator was 0. See [EVM](./evm).
- `ScenarioImpact.margin_delta_pct` and `burn_rate_delta_pct` are left out (`undefined`) on multi-project composite totals, because percentage-point changes from different projects don't add up.
- `UtilizationMetrics` is documented in the [engine README](https://github.com/tafreeman/financial-scenario-engine/blob/main/server/engine/README.md), since it has no page here.

### `ScenarioResult`

`executeScenario()` returns this object, which carries the request, the current state, and any projected change or analysis that applies.

| Field | Meaning |
|-------|---------|
| `operation`, `timestamp` | The request, and when it ran |
| `project_name?`, `projects_involved` | What it touched |
| `current` | `{ labor, margin, budget }` now |
| `projected?`, `impact?` | After the change, and the difference. Mutation scenarios only. |
| `evm?`, `utilization?` | Analysis results |
| `portfolio?` | `total_burn`, `total_margin_pct`, `total_margin_dollars`, `project_summaries` |
| `warnings` | Strings, never undefined |
| `error?` | Set when the operation can't run, for example a reallocation where one of the two project names is blank. A reallocation with fewer than two names is not an error: it falls back to a portfolio burn-rate check with a warning. An unknown project is not an error: it runs as a new project with default values and a warning. When `error` is set, the money fields are zeros and shouldn't be shown, and the API returns 422. |
| `sub_results?` | One result per sub-operation of a composite |

### `V2Response`

The body of `POST /api/scenario/v2`: `engine` (a `ScenarioResult`), `narrative`, `model`, and optionally `tokensUsed`, `error` and `narrative_check`. `narrative_check` appears only for LLM narration and has the shape `{ checked, unsupported }`, giving how many `$` and `%` figures it checked and which of them weren't found in `engine`.
