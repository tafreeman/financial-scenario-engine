# Client

This is the web UI, a React + Vite + Tailwind CSS single-page app.

- **Production:** the Express server serves the built files from `client/dist/`.
- **Development:** the Vite dev server runs on `http://localhost:5173` and proxies `/api` to the API server at `http://127.0.0.1:3000`.

## Run it

From the repo root:

```bash
# Install root and client dependencies
npm run install:all

# Start the API server and the client dev server (hot reload)
npm run dev

# Production build (output: client/dist/)
npm run build
```

Client-only scripts are listed in `client/package.json`.

## Screens

| Tab | Component | What it does |
|-----|-----------|--------------|
| Dashboard | `Dashboard.tsx` | Total budget, monthly burn, blended margin, headcount, and a per-project table. Reads `GET /api/dashboard`. |
| AI Analyst | `Chat.tsx` | Sends a question to `POST /api/scenario/v3`. Shows the answer (markdown) and results (`ScenarioCards.tsx`). Lists recent queries from `GET /api/scenarios`. |
| Staffing | `StaffingView.tsx` | Adds and deactivates staffing assignments. Shows the rate card. |
| Settings | `SettingsPanel.tsx` | Sets the LLM provider (`github`, `ollama`, or `openrouter`), model, endpoint, key, and API token. Tests the connection. Saves with `PUT /api/config`. |

## API token

Routes that write data, plus the scenario and Excel import routes, need the `x-app-token` header. Paste the server's `APP_API_TOKEN` into the **API Token** field on the Settings screen. The client keeps it in `localStorage` under `app_api_token` and sends it as `x-app-token`.

## API client (`src/api.ts`)

Every HTTP call goes through `api.ts`. Each function hits one endpoint and returns a typed result. It throws on a non-OK response.

| Function | Endpoint |
|----------|----------|
| `getDashboard()` | `GET /api/dashboard` |
| `getProjects()` | `GET /api/projects` |
| `addProject(data)` | `POST /api/projects` |
| `getStaffing(projectId?)` | `GET /api/staffing` |
| `addStaffing(data)` | `POST /api/staffing` |
| `removeStaffing(id)` | `DELETE /api/staffing/:id` (sets the assignment inactive) |
| `getRates()` | `GET /api/rates` |
| `getModels()` | `GET /api/models` |
| `runScenarioV2(query, skipNarrative?)` | `POST /api/scenario/v2` |
| `runScenarioV3(query)` | `POST /api/scenario/v3` |
| `getScenarios(limit?)` | `GET /api/scenarios` |
| `getConfig()` | `GET /api/config` (PAT and API key are masked) |
| `updateConfig(data)` | `PUT /api/config` |

## Other source files

- `App.tsx`: header and tab bar.
- `format.ts`: `fmt` (dollars), `fmtDelta` and `fmtPctDelta` (signed deltas), `deltaColor` (CSS class for a change).
- `components/provider-config.ts`: maps each LLM provider to its Settings panel and config keys. It has a unit test in `components/__tests__/`.
- `pages/` and `src/site/`: the static overview site. `npm run build:pages` writes it to `dist-pages/`.

## Dependencies

See `client/package.json` for versions.

## Vite dev proxy

`client/vite.config.ts` sets the dev server port to 5173 and proxies `/api` to `http://127.0.0.1:3000`. So browser calls to `/api` skip CORS issues in development.
