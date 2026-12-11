# Executor

`server/engine/executor.ts` is the entry point for running complete scenarios. It calls the pure calculation functions on a portfolio snapshot you pass in and assembles the `ScenarioResult` envelope. It does no database I/O.

## Functions

### `executeScenario(operation, portfolio, asOfDate?)`

Main entry point. Takes a `ScenarioOperation` and a pre-loaded `PortfolioSnapshot`, and returns a `ScenarioResult`. It is synchronous. `asOfDate` sets the reference date for time-based figures. Without it the engine uses the current time, so pass a date for repeatable output.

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

Fuzzy-find a project by name from the snapshot.

```typescript
resolveProject("alpha", snapshot);
// → ProjectSnapshot for "Alpha"
```

---

### `resolveRole(role, categories)`

Fuzzy-find a labor category by role name.

```typescript
resolveRole("Sr Dev", categories);
// → LaborCategory for "Senior Developer"
```

## Execution Flow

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
