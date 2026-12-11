# Executor

`server/engine/executor.ts` is the entry point for running complete scenarios. It calls the pure calculation functions on a portfolio snapshot you pass in and assembles the `ScenarioResult` envelope. It does no database I/O, so loading data from the database stays outside the engine entirely.

## Functions

### `executeScenario(operation, portfolio, asOfDate?)`

This is the main entry point of the engine. It takes a `ScenarioOperation` and a pre-loaded `PortfolioSnapshot` and synchronously returns a `ScenarioResult`. The `asOfDate` argument sets the reference date for time-based figures and defaults to the current time, so pass a date whenever you need repeatable output.

```typescript
import { executeScenario } from "./engine/index.js";
import { loadPortfolioSnapshot } from "../loaders.js";

const result = executeScenario(
  {
    action: "swap",
    project: "Alpha",
    remove: [{ role: "Senior Developer", count: 1 }],
    add: [{ role: "Mid-level Developer", count: 2 }]
  },
  loadPortfolioSnapshot()
);
```

**Steps:**
1. Resolve project by name (fuzzy match)
2. Calculate current metrics (labor → margin → budget)
3. Apply mutation (swap/add/remove/etc.)
4. Calculate projected metrics
5. Compute delta (`ScenarioImpact`)
6. Return `ScenarioResult` envelope

---

### `resolveProject(name, snapshot)`

Locates a project in the snapshot using fuzzy name matching, so a loose name like "alpha" resolves to the actual project record.

```typescript
resolveProject("alpha", snapshot);
// → ProjectSnapshot for "Alpha"
```

---

### `resolveRole(role, categories)`

Locates a labor category using fuzzy role-name matching, using the role abbreviation map, so that shorthand like "Sr Dev" resolves to the full category name.

```typescript
resolveRole("Sr Dev", categories);
// → LaborCategory for "Senior Developer"
```

## Execution Flow

The diagram shows the same sequence as the steps above, including the branch between mutations, which project a new state, and analyses, which only report on the current one.

```mermaid
graph TD
    A[ScenarioOperation + PortfolioSnapshot] --> C[resolveProject]
    C --> D[calcProjectLabor - Current]
    D --> E[calcProjectMarginFromLabor]
    E --> F[calcBudgetMetrics]
    F --> G{Is mutation?}
    G -->|Yes| H[Apply mutation]
    H --> I[calcProjectLabor - Projected]
    I --> J[calcScenarioImpact]
    G -->|No| K[Analysis only]
    K --> L[calcEvm / calcUtilization]
    J --> M[ScenarioResult]
    L --> M
```
