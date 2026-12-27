# Frontend: React Client

The web interface is a single-page app built with React 19, Vite and Tailwind CSS. In production, Express serves the built `client/dist` as static files, while in development the client runs on `http://localhost:5173` and proxies `/api` to the server.

## Project Structure

```
client/
├── index.html           HTML entry point
├── package.json         Client-only dependencies
├── vite.config.ts       Vite config with API proxy
├── vite.pages.config.ts Vite config for the GitHub Pages site build
├── tailwind.config.js   Tailwind theme (navy/steel app palette, Console surfaces)
├── postcss.config.js    PostCSS (Tailwind + Autoprefixer)
├── tsconfig.json        TypeScript config
├── pages/               HTML entry point for the Pages build
├── public/              Files copied as is into the build
└── src/
    ├── main.tsx         React root mount
    ├── index.css        Tailwind base styles
    ├── App.tsx          Shell: header + tab navigation
    ├── api.ts           Typed fetch client (all API calls)
    ├── format.ts        Number/currency formatting helpers
    ├── site/            Landing page for the Pages build
    └── components/
        ├── Dashboard.tsx     Stat cards and project health table
        ├── Chat.tsx          AI scenario query interface + history
        ├── ScenarioCards.tsx  Structured display of ScenarioResult
        ├── StaffingView.tsx   Staffing CRUD table + labor rate card
        ├── SettingsPanel.tsx  Settings state, load, Save and Test Connection
        ├── settings/          One section per provider, plus the picker,
        │                      sampling fields, API token and privacy cards
        └── provider-config.ts Provider to config-key mapping
```

## Tabs

| Tab | Component | Description |
|-----|-----------|-------------|
| Dashboard | `Dashboard.tsx` | Total budget, monthly burn, blended margin and headcount, then a per-project table with a budget health bar |
| AI Analyst | `Chat.tsx` | Ask a scenario question in plain English, with quick-start chips, a markdown narrative and expandable results |
| Staffing | `StaffingView.tsx` | Add, filter and remove staffing assignments, with the labor rate card below |
| Settings | `SettingsPanel.tsx` | LLM provider, credentials, model, endpoint and a connection test |

## Typed Fetch Client (`api.ts`)

All HTTP calls go through the `api` object in `api.ts`. Each method maps to one endpoint and returns a typed response, and every request carries the `x-app-token` header when a token is stored in the browser.

| Function | Endpoint | Description |
|----------|----------|-------------|
| `api.getDashboard()` | `GET /api/dashboard` | Portfolio summary |
| `api.getProjects()` | `GET /api/projects` | Project list |
| `api.addProject(data)` | `POST /api/projects` | Create project |
| `api.getStaffing(projectId?)` | `GET /api/staffing` | Staffing list |
| `api.addStaffing(data)` | `POST /api/staffing` | Add assignment |
| `api.removeStaffing(id)` | `DELETE /api/staffing/:id` | Deactivate assignment |
| `api.getRates()` | `GET /api/rates` | Rate card |
| `api.getModels()` | `GET /api/models` | Model list for Settings |
| `api.runScenarioV2(query, skipNarrative?)` | `POST /api/scenario/v2` | Parse the question and run one engine scenario |
| `api.runScenarioV3(query)` | `POST /api/scenario/v3` | Agentic flow that picks and runs scenarios |
| `api.getScenarios(limit?)` | `GET /api/scenarios` | Query history |
| `api.getConfig()` | `GET /api/config` | Config (secrets masked) |
| `api.updateConfig(entries)` | `PUT /api/config` | Update config |

## Formatting Helpers (`format.ts`)

| Helper | Output example |
|--------|---------------|
| `fmt(1234567)` | `$1,234,567` |
| `fmtDelta(1234)` | `+$1,234` |
| `fmtDelta(-1234)` | `-$1,234` |
| `fmtDelta(0.3)` | `$0` (no sign on a value that rounds to zero) |
| `fmtSigned(2)` | `+2` |
| `fmtPctDelta(3.2)` | `+3.2%` |
| `deltaColor(n, invertPositive?)` | A Tailwind text color class, green for a good change and red for a bad one |

## Vite Dev Proxy

In development, `vite.config.ts` proxies `/api` requests to the Express server, so the client can use relative paths in both modes:

```typescript
proxy: {
  "/api": "http://127.0.0.1:3000"
}
```

## Dependencies

The main packages are React, Vite, Tailwind CSS, `react-markdown` (which renders the AI narrative), and `lucide-react` (icons), and `client/package.json` lists the rest with their versions.
