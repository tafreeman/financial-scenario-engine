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
1. Resolve project by name (see `resolveProject` below). If the name isn't in the portfolio, or a project-level action names none, model a new project with default values (see below)
2. Calculate current metrics (labor → margin → budget)
3. Apply mutation (swap/add/remove/etc.)
4. Calculate projected metrics
5. Compute delta (`ScenarioImpact`)
6. Return `ScenarioResult` envelope

---

### `resolveProject(name, snapshot)`

Locates a project in the snapshot. An exact name wins, ignoring case. Otherwise every word of the name must be a whole word of exactly one project's name, so a short name like "alpha" resolves to "Project Alpha". A name that shares only some words ("Project Omega" and "Project Zeta"), or that fits two projects, is not a match.

```typescript
resolveProject("alpha", snapshot);
// → ProjectSnapshot for "Project Alpha"
```

---

### Missing projects: `defaultProject(name, id, asOfDate)`

When an operation names a project the portfolio doesn't have, or a project-level action (staffing changes, `timeline_extension`, `unexpected_cost`, `evm_analysis`) names none, the executor adds a new project to its copy of the snapshot and runs on that. It used to return an error, or borrow the first project for timeline and cost changes. A result carries a warning that says which project was modelled.

| Field | Value | Source |
|-------|-------|--------|
| `name` | The name asked for, or `New project` when none was given | |
| `total_budget`, `spent_to_date` | 0 | `projects` table in `server/db.ts`; `POST /api/projects` in `server/routes.ts` |
| `status` | `active` | `projects` table |
| `start_date`, `end_date` | The as-of date | The route leaves dates blank, and the timeline and EVM math can't run on a blank date |
| `staffing` | none | |
| `id` | Negative, so it can't clash with a database row | |

Nothing is saved: the engine does no database I/O ([ADR 001](../decisions/001-llm-engine-separation)). `burn_rate_check` and `margin_analysis` with no project named still report on the whole portfolio. No ADR set this policy; the owner asked for it.

---

### `resolveRole(role, categories)`

Locates a labor category using fuzzy role-name matching, using the role abbreviation map, so that shorthand like "Sr Dev" resolves to the full category name. It is a helper for callers: `executeScenario` does its own role lookup in `scenarios.ts`. Pass an optional `warnings` array as the third argument to be told about a loose match.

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
