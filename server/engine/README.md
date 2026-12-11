# Financial calculation engine

The engine turns a staffing plan into numbers: cost, margin, runway, earned value, and what changes when you swap people, change rates or extend a project. I keep it pure so it's easy to test. The calculation modules are synchronous and deterministic, and they never touch the database.

`executor.ts` runs it. `executeScenario(operation, portfolio, asOfDate?)` takes a `PortfolioSnapshot` you've already loaded and returns a `ScenarioResult`. Loading happens outside the engine, in `loadPortfolioSnapshot()` in `server/loaders.ts`.

The reference for each module is in the docs site, under `docs/engine/`. This file covers the design rules, the two modules the docs don't, and how to run the tests.

## How it fits together

```
PortfolioSnapshot (loaded by server/loaders.ts)
        │
        ▼
  executor.ts
        ├── labor.ts        calcProjectLabor()
        ├── margin.ts       calcProjectMarginFromLabor()
        ├── budget.ts       calcBudgetMetrics()
        ├── evm.ts          calcEvm()
        ├── utilization.ts  calcUtilization()
        ├── scenarios.ts    applySwap/Add/Remove/…, calcScenarioImpact()
        ├── matching.ts     fuzzy project and role names
        └── portfolio.ts    calcPortfolioMetrics()
        │
        ▼
  ScenarioResult ──▶ narrative.ts  generateNarrative() (called by routes.ts)
```

`validation.ts` sits in front of all this: it checks LLM-produced operations before they reach `executeScenario()`.

## Module reference

Each module has a page in the docs. Start with the one for the number you're after.

| Module | Docs |
|--------|------|
| `types.ts` | [Types & constants](../../docs/engine/types.md) |
| `labor.ts` | [Labor](../../docs/engine/labor.md) |
| `margin.ts` | [Margin](../../docs/engine/margin.md) |
| `budget.ts` | [Budget](../../docs/engine/budget.md) |
| `evm.ts` | [EVM](../../docs/engine/evm.md) |
| `scenarios.ts` | [Scenarios](../../docs/engine/scenarios.md) |
| `portfolio.ts` | [Portfolio](../../docs/engine/portfolio.md) |
| `matching.ts` | [Matching](../../docs/engine/matching.md) |
| `narrative.ts` | [Narrative](../../docs/engine/narrative.md) |
| `executor.ts` | [Executor](../../docs/engine/executor.md) |

`index.ts` re-exports `types`, `labor`, `margin`, `budget`, `evm`, `utilization`, `scenarios`, `portfolio` and `matching`, plus `executeScenario`, `resolveProject` and `resolveRole` from the executor. It doesn't export `narrative` or `validation`; import those by path.

### `utilization.ts`

Works out how busy and how profitable a staffing list is. It has no docs page.

`calcUtilization(staffing, availableHoursPerPerson = 40)` takes a `StaffingRecord[]` and returns `UtilizationMetrics`. It treats every assigned hour as billable. An empty list gives all zeros.

| Field | Formula |
|-------|---------|
| `utilization_rate` | `Σ hours / (headcount × availableHoursPerPerson) × 100` |
| `effective_bill_rate` | `Σ(bill_rate × hours) / Σ hours`; this is weekly revenue over weekly hours |
| `revenue_per_employee` | `Σ(bill_rate × hours) / headcount`; this is weekly revenue per person, not monthly |
| `break_even_utilization` | `blended cost rate / blended bill rate × 100` |

The smaller helpers are exported too: `calcUtilizationRate`, `calcEffectiveBillRate`, `calcRevenuePerEmployee` and `calcBreakEvenUtilization`. `executeScenario` returns it as `utilization` for `burn_rate_check` and `margin_analysis`.

### `validation.ts`

LLM output is untrusted, so `scenarioOperationSchema` (Zod) checks every operation before the engine sees it. See [ADR-001](../../docs/decisions/001-llm-engine-separation.md) and [Reliability at the LLM Boundary](../../docs/guide/ai-workflows.md#reliability-at-the-llm-boundary).

- It's strict. Unknown keys are rejected at every depth, including inside `sub_operations`. Nothing is coerced.
- `new_end_date` must be a real `YYYY-MM-DD` date. `2026-02-30` is rejected.
- Counts must be positive integers. Hours must be above 0 and at most 168. A `rate_changes` entry needs at least one rate.
- A mutation has to carry a payload. `add` needs `add[]`, `remove` needs `remove[]`, `timeline_extension` needs `extension_months` or `new_end_date`, `what_if_composite` needs `sub_operations[]`, and so on. Without this, a payload-less operation parses fine and runs as a zero-impact no-op that looks like a real answer. `swap` needs `remove[]` or `add[]`; `reallocation` needs both. An empty array counts as missing.
- `burn_rate_check`, `margin_analysis` and `evm_analysis` need no payload.

`server/ai.ts` runs it on both the V2 parse path and the V3 tool-call path.

## Run the tests

Run the suite after any change to a formula, since the other modules build on `labor.ts` and `types.ts`.

```bash
npm test                                          # whole suite, from the repo root
npx vitest run server/engine/__tests__/evm.test.ts   # one file
```

Engine tests are in `server/engine/__tests__/`, roughly one file per module. The pass count is whatever the command prints. See [Testing](../../docs/reference/testing.md) for what each file covers.

## Design principles

These five rules are why the engine is easy to test and its numbers can be trusted. Keep to them when you add code.

1. **Pure computation.** Calculation modules take explicit inputs and return explicit outputs.
2. **Immutability.** Mutation functions return new arrays and never modify their inputs.
3. **Safe arithmetic.** `safeDivide()` stops `Infinity` and `NaN` from spreading.
4. **Determinism.** The same inputs give the same output. The LLM provides intent; the engine provides numbers. Pass `asOfDate` when dates matter.
5. **Separation from AI.** The engine knows nothing about LLM providers or prompts. Database reads live in `server/loaders.ts`, so the engine has no DB dependency.
