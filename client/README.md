# Client

This is the web user interface, a single-page application built with React, Vite, and Tailwind CSS. The browser loads a single HTML document and the application rewrites it with JavaScript as you navigate between tabs, which is why the interface and the API can share a single server in production.

- **Production:** the Express server serves the built files from `client/dist/`, so you open the API server's address on port 3000 and the interface loads from the same origin as the API.
- **Development:** two processes run side by side, with the API server listening on `http://127.0.0.1:3000` and the Vite development server running on `http://localhost:5173`, which is the address that you open in your browser. Vite forwards every `/api` request to the API server (see [Vite dev proxy](#vite-dev-proxy)), so both processes behave like one application.

## Run it

From the repo root:

```bash
# Install root and client dependencies (the client needs its own packages)
npm run install:all

# Start the API server and the client dev server, with hot reload
npm run dev

# Production build, written to client/dist/
npm run build
```

`npm run dev` starts both processes in a single terminal, so you never need to launch the API server independently. The scripts that apply to the client alone are listed in `client/package.json`.

## Screens

| Tab | Component | What it does |
|-----|-----------|--------------|
| Dashboard | `Dashboard.tsx` | Total budget, monthly burn, blended margin, headcount, and a per-project table. Reads `GET /api/dashboard`. |
| AI Analyst | `Chat.tsx` | Sends a question to `POST /api/scenario/v3`. Shows the answer as markdown and the results in `ScenarioCards.tsx`. Lists recent queries from `GET /api/scenarios`. |
| Staffing | `StaffingView.tsx` | Adds and deactivates staffing assignments. Shows the rate card. |
| Settings | `SettingsPanel.tsx` | Sets the LLM provider (`github`, `ollama`, or `openrouter`), model, endpoint, key, and API token. Tests the connection. Saves with `PUT /api/config`. |

## API token

The API protects its write routes with a shared secret, which the client sends in the `x-app-token` authentication header on every request. Routes that modify data, along with the scenario and Excel import routes, reject any request that lacks the token. Without it you can read the dashboard, but you cannot save your configuration, change staffing or run a scenario.

To set it up:

1. Get the token. If you set the `APP_API_TOKEN` environment variable for the server, that value is the token. If you didn't, the server generates one at startup and prints it once to its console. A generated token changes every time the server restarts, so set `APP_API_TOKEN` yourself whenever you want the authentication token to remain the same across restarts.
2. Open **Settings** and paste the token into the **API Token** field, then click **Save Settings**. The token is stored in this browser, and the rest of your configuration goes to the server.

The client keeps the token in `localStorage` under `app_api_token`, which means it is stored in this browser only, and the client attaches it as `x-app-token` to every request.

## API client (`src/api.ts`)

Every HTTP call goes through `api.ts`, where each function calls exactly one endpoint and returns a typed result. Each function also throws an error on any response that is not OK, so the components that call them can handle failures consistently.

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
- `format.ts`: `fmt` (dollars), `fmtDelta`, `fmtSigned` and `fmtPctDelta` (signed deltas, with no sign on a value that rounds to zero), `deltaColor` (CSS class for a change).
- `components/provider-config.ts`: maps each LLM provider to its Settings panel and the configuration keys it uses, and it has a unit test in `components/__tests__/`.
- `pages/` and `src/site/`: the static overview site, which `npm run build:pages` generates and writes to `dist-pages/`.

## Dependencies

The exact dependency versions are listed in `client/package.json`, which is the authoritative source for them.

## Vite dev proxy

The client calls relative paths such as `/api/dashboard`. In development, `client/vite.config.ts` sets the development server to port 5173 and forwards `/api` to `http://127.0.0.1:3000`. Because the browser communicates only with port 5173, the client needs no cross-origin resource sharing (CORS) configuration and no hard-coded API address.
