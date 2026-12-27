# Architecture

## High-Level Overview

```
┌─────────────────────────────────────────────────┐
│ Browser UI                                      │
│ React 19 + Vite + Tailwind                      │
│ Dashboard │ AI Analyst │ Staffing │ Settings    │
└──────────────────┬──────────────────────────────┘
                   │ REST API
┌──────────────────┴──────────────────────────────┐
│ Express Server                                  │
│  routes.ts   db.ts   ai.ts   import/excel/      │
│                      │                           │
│                      ▼                           │
│             server/engine/                      │
│     deterministic financial calculations        │
└───────────────┬───────────────────────┬─────────┘
                │                       │
                ▼                       ▼
      Local SQLite data           Optional LLM provider
        data/finimpact.db         Ollama or OpenRouter
```

## Key Design Constraint

::: warning CRITICAL SEPARATION
The calculation engine never calls the LLM, and no module in `server/engine/` imports the AI client. A unit test, `server/__tests__/layer-contract.test.ts`, fails when an engine module imports anything except other engine modules and Zod. The LLM parses intent, chooses which scenarios to run in the agentic (V3) flow, and optionally narrates results, while every financial number in a result comes from the engine.
:::

## Project Structure

```
financial-scenario-engine/
├── server/                     Express + TypeScript backend
│   ├── index.ts                Entry point, static file serving
│   ├── db.ts                   SQLite schema, seed data, queries
│   ├── loaders.ts              Loads the portfolio snapshot the engine runs on
│   ├── auth.ts                 API token check (x-app-token)
│   ├── ssrf.ts                 Checks on LLM endpoint URLs
│   ├── ai.ts                   LLM client (GitHub Models + OpenRouter + Ollama)
│   ├── routes.ts               REST API endpoints
│   ├── engine/                 Financial calculation engine
│   │   ├── types.ts            Shared types and constants
│   │   ├── labor.ts            Labor cost/revenue metrics
│   │   ├── margin.ts           Margin and profitability
│   │   ├── budget.ts           Burn rate and budget exhaustion
│   │   ├── evm.ts              Earned Value Management
│   │   ├── utilization.ts      Utilization rate metrics
│   │   ├── scenarios.ts        Staffing mutations
│   │   ├── portfolio.ts        Portfolio-level aggregation
│   │   ├── matching.ts         Fuzzy role-name matching
│   │   ├── narrative.ts        Template-based narrative
│   │   ├── validation.ts       Zod schema for ScenarioOperation
│   │   ├── executor.ts         Scenario orchestration
│   │   └── __tests__/          Vitest unit tests
│   ├── evals/                  Intent and faithfulness evals
│   └── import/excel/           Excel workbook preview (nothing is saved)
├── client/                     React + Vite + Tailwind SPA
│   └── src/
│       ├── App.tsx             Tab navigation shell
│       ├── api.ts              Typed fetch client
│       ├── format.ts           Formatting helpers
│       └── components/         Dashboard, Chat, Staffing, Settings
├── tests/e2e/                  Playwright tests
├── data/                       SQLite database
└── start.bat                   Windows launcher
```

## Data Flow

### Server Layers

```mermaid
graph TD
    A[Express Routes] --> B[ai.ts - LLM Client]
    A --> C[db.ts - Database]
    A --> D[engine/ - Calculations]
    B --> E[GitHub Models API - retired]
    B --> O[OpenRouter]
    B --> F[Ollama Local]
    C --> G[(SQLite)]
    D --> H[Pure Functions]
```

### Engine Architecture

```mermaid
graph LR
    subgraph "Engine Modules"
        L[labor.ts] --> |LaborMetrics| X[executor.ts]
        Ma[margin.ts] --> |MarginMetrics| X
        Bu[budget.ts] --> |BudgetMetrics| X
        Ev[evm.ts] --> |EvmMetrics| X
        Sc[scenarios.ts] --> |mutations| X
        Po[portfolio.ts] --> |aggregation| X
    end
    X --> R[ScenarioResult]
    R --> N[narrative.ts]
```

## Database

All data lives in a single SQLite file (`data/finimpact.db`), so there is no database server to install or run.

- `initSchema()` in `server/db.ts` creates the tables on first run.
- The database runs in WAL journal mode, so reads do not block on a write.
- `better-sqlite3` gives a synchronous API, so database calls need no `await`.

### Tables

| Table | Purpose |
|-------|---------|
| `projects` | Project budgets, dates, status |
| `labor_categories` | Bill/cost rate card |
| `staffing` | Per-person assignments (project × role × hours) |
| `scenarios` | Query history log |
| `config` | App configuration (LLM provider, PAT, model) |
