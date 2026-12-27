# Calculation Engine

`server/engine/` holds the deterministic financial calculation engine that computes every number in a scenario result. Its modules are pure functions with no I/O, no side effects and no LLM calls, so you can test each one with plain values.

## Architecture

```mermaid
graph TD
    T[types.ts<br/>Interfaces + Constants] --> L[labor.ts]
    T --> Ma[margin.ts]
    T --> Bu[budget.ts]
    T --> Ev[evm.ts]
    T --> Ut[utilization.ts]
    T --> Sc[scenarios.ts]
    T --> Po[portfolio.ts]
    T --> Mt[matching.ts]
    T --> Na[narrative.ts]
    T --> Va[validation.ts]

    L --> X[executor.ts]
    Ma --> X
    Bu --> X
    Ev --> X
    Ut --> X
    Sc --> X
    Po --> X
    Mt --> X

    X --> |ScenarioResult| Na
    Va --> |scenarioOperationSchema| X

    DB[(db.ts)] --> LD[server/loaders.ts<br/>loadPortfolioSnapshot]
    LD --> |PortfolioSnapshot| X
```

## Design Principles

| Principle | Description |
|-----------|-------------|
| Pure computation | Calculation modules take explicit inputs and return explicit outputs |
| Immutability | Staffing mutations such as `applySwap()` return a new array and leave the input unchanged |
| Safe arithmetic | `safeDivide()` in `types.ts` returns a fallback instead of `Infinity` or `NaN` |
| Determinism | The same inputs and as-of date give the same output. Without an as-of date, date-based results use the current date |
| AI separation | The engine imports nothing from the AI client and knows nothing about providers or prompts. `server/__tests__/layer-contract.test.ts` checks its imports |

## Module Map

| Module | Purpose | Key export |
|--------|---------|------------|
| [`types.ts`](./types) | Interfaces + constants | All shared types |
| [`labor.ts`](./labor) | Labor cost/revenue | `calcProjectLabor()` |
| [`margin.ts`](./margin) | Profitability | `calcProjectMargin()` |
| [`budget.ts`](./budget) | Burn rate + exhaustion | `calcBudgetMetrics()` |
| [`evm.ts`](./evm) | Earned Value Management | `calcEvm()` |
| `utilization.ts` | Resource utilization | `calcUtilization()` |
| [`scenarios.ts`](./scenarios) | Staffing mutations | `applySwap()`, `calcScenarioImpact()` |
| [`portfolio.ts`](./portfolio) | Portfolio aggregation | `calcPortfolioMetrics()` |
| [`matching.ts`](./matching) | Fuzzy role matching | `fuzzyMatch()` |
| [`narrative.ts`](./narrative) | Template narratives | `generateNarrative()` |
| `validation.ts` | LLM trust-boundary schema | `scenarioOperationSchema` |
| [`executor.ts`](./executor) | Orchestration | `executeScenario()` |

> `utilization.ts` and `validation.ts` have no page here, so see `server/engine/README.md` for both.

## Tests

```bash
npm test
```

This runs the whole Vitest suite, including the engine tests in `server/engine/__tests__/`. See [Testing](../reference/testing.md) for what each file covers.
