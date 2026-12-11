# Client

This is the web UI, a single-page app built with React, Vite, and Tailwind CSS. The browser loads one HTML page and the app updates it with JavaScript, so the UI and the API can share one server in production.

- **Production:** the Express server serves the built files from `client/dist/`. You open the API server's address (port 3000) and get the UI.
- **Development:** two processes run. The API server listens on `http://127.0.0.1:3000`, and the Vite dev server runs on `http://localhost:5173`. Open port 5173 in your browser. Vite forwards `/api` requests to the API server (see [Vite dev proxy](#vite-dev-proxy)).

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

`npm run dev` starts both processes in one terminal. Client-only scripts are listed in `client/package.json`.

## Screens

| Tab | Component | What it does |
|-----|-----------|--------------|
| Dashboard | `Dashboard.tsx` | Total budget, monthly burn, blended margin, headcount, and a per-project table. Reads `GET /api/dashboard`. |
| AI Analyst | `Chat.tsx` | Sends a question to `POST /api/scenario/v3`. Shows the answer as markdown and the results in `ScenarioCards.tsx`. Lists recent queries from `GET /api/scenarios`. |
| Staffing | `StaffingView.tsx` | Adds and deactivates staffing assignments. Shows the rate card. |
| Settings | `SettingsPanel.tsx` | Sets the LLM provider (`github`, `ollama`, or `openrouter`), model, endpoint, key, and API token. Tests the connection. Saves with `PUT /api/config`. |

## API token

The API protects its write routes with a shared secret, the `x-app-token` header. Routes that change data, plus the scenario and Excel import routes, reject requests without it. Without the token, you can read the dashboard but cannot save settings or run a scenario.

To set it up:

1. Get the token. If you set `APP_API_TOKEN` in the server's environment, that's the token. If you didn't, the server generates one at startup and prints it once to its console. A generated token changes every time the server restarts, so set `APP_API_TOKEN` if you want it to stay the same.
2. Open **Settings** and paste the token into the **API Token** field.

The client keeps the token in `localStorage` under `app_api_token` in this browser only. It sends the token as `x-app-token` on each request.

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

The client calls relative paths such as `/api/dashboard`. In development, `client/vite.config.ts` sets the dev server to port 5173 and forwards `/api` to `http://127.0.0.1:3000`. The browser only talks to port 5173, so the client needs no CORS setup and no hard-coded API address.
