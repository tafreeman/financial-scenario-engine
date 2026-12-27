# Configuration

## LLM Provider Setup

### OpenRouter (Cloud)

OpenRouter provides hosted models, and you can configure it either in the Settings tab or through the configuration API, following these steps:

1. Create an API key at [openrouter.ai](https://openrouter.ai/), which is the authentication credential the application presents with each request.
2. In **Settings**, choose **OpenRouter**, paste the key, and save. Alternatively, send `PUT /api/config` with `{"llm_provider": "openrouter", "openrouter_api_key": "<your key>"}`, which requires the `x-app-token` authentication header (see `server/auth.ts`). A third option is to set the `OPENROUTER_API_KEY` environment variable and `llm_provider=openrouter` in the configuration table directly.
3. The default model is a `:free` (no-charge) model, and the current catalog of free models is available at `GET https://openrouter.ai/api/v1/models`.

### Ollama (Local)

Ollama runs models on your own machine and is the default provider for a new database, so it requires no API key.

1. Install [Ollama](https://ollama.com/).
2. Pull a model with `ollama pull llama3.2`, which downloads the default model locally.
3. Open the application and go to the **Settings** tab.
4. Select **Ollama (Local)** as the provider.
5. Confirm that the endpoint is `http://localhost:11434/v1/chat/completions`, which is the default.
6. Click **Save Settings**, then **Test Connection**. The test sends one real question through the saved configuration, so the API token must already be saved in Settings, or the server rejects the request.

Plain `http` is accepted only for `localhost`, which means that any other Ollama host must use `https`. It also must not resolve to a private network address such as `192.168.x.x`, which the server's SSRF checks reject.

### Legacy GitHub Models configuration

Do not create a GitHub token for the retired default endpoint, and for a new setup choose Ollama or OpenRouter. On startup, the app migrates an existing GitHub setting that points to that endpoint to Ollama, and it leaves custom GitHub endpoints unchanged.

### Default Models

| Provider | Default model |
|----------|--------------|
| OpenRouter | `nvidia/nemotron-3-ultra-550b-a55b:free` |
| Ollama | `llama3.2` |

## Database

All of the application's data is stored in `data/finimpact.db`, which is a single SQLite file, so backing up or resetting the database means handling only that one file.

| Action | How |
|--------|-----|
| **Back up** | Copy `data/finimpact.db` |
| **Reset to sample data** | Delete the `.db` file, which the app recreates on startup |
| **View/edit data** | Use any SQLite client (e.g., DB Browser for SQLite) |

The tables are listed in [Architecture](../guide/architecture.md#database).

## Adding Labor Categories

Labor categories are ordinary rows in the `labor_categories` table, so you add one by inserting a row directly into SQLite:

::: code-group

```sql [SQL]
INSERT INTO labor_categories (name, bill_rate, cost_rate)
VALUES ('Data Engineer', 205, 155);
```

```bash [Command line]
sqlite3 data/finimpact.db \
  "INSERT INTO labor_categories (name, bill_rate, cost_rate) VALUES ('Data Engineer', 205, 155);"
```

:::

## Changing AI Behavior

The model's behavior is governed by prompt constants, which you can modify in `server/ai.ts`:

| Constant | Controls |
|----------|----------|
| `PARSE_INTENT_PROMPT` | How the LLM parses natural-language queries into `ScenarioOperation` JSON |
| `NARRATE_PROMPT` | How the LLM narrates engine results |
| `AGENTIC_SYSTEM_PROMPT` | How the V3 agentic analysis behaves |

## Connecting Real Data

There is no bulk import, so you add your own projects and staffing one at a time through the API: create each project with `POST /api/projects`, set what it has spent with `PATCH /api/projects/:id`, and add each person with `POST /api/staffing` (see [Endpoints](../api/endpoints.md#projects)). Labor rates have no write route, so you edit the `labor_categories` table directly (see [Adding Labor Categories](#adding-labor-categories)).

To start every new database from your own figures instead, replace the seed data in `seedSampleData()` in `server/db.ts`.

::: warning Seed Data & Tests
Changing `seedSampleData()` may break end-to-end tests that contain hardcoded assertions against the sample values.
:::

## Environment Variables

Configuration comes in two kinds, and each kind is stored in a different place:

- **LLM provider settings**, meaning the provider, model, endpoint, and credentials, are stored in the SQLite `config` table. You modify them in the Settings tab or through `PUT /api/config`, and they persist across restarts.
- **Deployment settings** are supplied through environment variables.

### Config keys

`PUT /api/config` accepts only these keys, and every value is a string. A key that was never set uses its default.

| Key | Purpose | Default |
|-----|---------|---------|
| `llm_provider` | `ollama`, `openrouter` or `github` | `ollama` |
| `ollama_model`, `ollama_endpoint` | Model and endpoint for Ollama | `llama3.2`, `http://localhost:11434/v1/chat/completions` |
| `openrouter_model`, `openrouter_endpoint` | Model and endpoint for OpenRouter or any OpenAI-compatible service | `nvidia/nemotron-3-ultra-550b-a55b:free`, `https://openrouter.ai/api/v1/chat/completions` |
| `openrouter_api_key` | Key for the OpenRouter provider | none |
| `model`, `endpoint`, `github_pat` | The same settings for the retired GitHub Models provider | `openai/gpt-4.1`, the retired `models.github.ai` URL, none |
| `temperature` | Sampling temperature for the AI Analyst, clamped to 0 to 2 | `0.2` |
| `max_tokens` | Reply limit for each AI Analyst step, clamped to 100 to 4000 | `2000` |
| `llm_timeout_ms` | Time limit for one attempt at a model call, at most 120000 | `30000` |

Settings has no field for `llm_timeout_ms`, so raise it through the API when a slow local model times out. One AI Analyst question still stops after 90 seconds in total.

```bash
curl -X PUT http://127.0.0.1:3000/api/config \
  -H "Content-Type: application/json" \
  -H "x-app-token: <token>" \
  -d '{"llm_timeout_ms": "80000"}'
```

### Deployment variables

| Variable | Purpose | Default |
|----------|---------|---------|
| `PORT` | Server port | `3000` (`3100` under Playwright E2E) |
| `HOST` | Bind address | `127.0.0.1` |
| `DB_PATH` | SQLite file location | `data/finimpact.db` |
| `CORS_ORIGIN` | Browser origin allowed to call the API when hosted or behind a proxy | Vite dev origins only |
| `TRUST_PROXY_HOPS` | How many reverse proxies sit in front of this process | `0` |
| `APP_API_TOKEN` | Shared secret for the `x-app-token` header on mutating routes, the AI scenario routes and Excel uploads | a new random token at each startup, printed once to the console |
| `NODE_ENV` | `production` makes the server open your browser at startup, as `start.bat` does | unset |
| `FSE_DISABLE_GH_TOKEN` | `1` stops the app from reading a GitHub token from `gh auth token` | unset |

```bash
PORT=4000 npm start
```

Two provider credentials can also be supplied through environment variables. These serve as a fallback that applies only when the configuration table holds no value: `GITHUB_TOKEN` (legacy GitHub Models only) and `OPENROUTER_API_KEY`.

The server does not load a `.env` file automatically, so although `.env.example` documents the variables, you must set them in your shell, container, or service manager before starting the server. Leave out a variable you don't need instead of setting it to an empty value, because an empty `DB_PATH` replaces the default database path.

::: warning Deploying beyond localhost
`CORS_ORIGIN` and `TRUST_PROXY_HOPS` both need attention before you put this behind a reverse proxy, because a wrong `TRUST_PROXY_HOPS` value collapses every client into one rate-limit bucket. See [Security → CORS Configuration](security.md#cors-configuration) and [Reverse-Proxy Mode](security.md#reverse-proxy-mode-trust-proxy-hops) for the full reasoning.
:::
