# Configuration

## LLM Provider Setup

### OpenRouter (Cloud)

OpenRouter provides hosted models, and you can configure it either in the Settings tab or through the configuration API, in these steps:

1. Create an API key at [openrouter.ai](https://openrouter.ai/), which is the credential the app presents on each request.
2. In **Settings**, choose **OpenRouter**, paste the key and save. Or `PUT /api/config` with `{"llm_provider": "openrouter", "openrouter_api_key": "<your key>"}` (this requires the `x-app-token` header, see `server/auth.ts`). Alternatively, set the `OPENROUTER_API_KEY` environment variable and `llm_provider=openrouter` in the config table directly
3. The default model is a `:free` (no-charge) model, and you can browse the current free catalog at `GET https://openrouter.ai/api/v1/models`.

### Ollama (Local)

Ollama runs models on your own machine and is the default provider for a new database, so it needs no API key.

1. Install [Ollama](https://ollama.com/)
2. Pull a model with `ollama pull llama3.2`, which downloads the default model to your machine.
3. Open the app → **Settings** tab
4. Select **Ollama (Local)** as provider
5. Confirm the endpoint is `http://localhost:11434/v1/chat/completions` (the default)
6. Click **Save**, then **Test Connection**. The test runs one real question through the saved settings, so the API token must already be saved in Settings or the request is rejected.

Plain `http` is accepted only for `localhost`, so any other Ollama host must use `https` and must not be a private network address such as `192.168.x.x`, which the server's SSRF checks reject.

### Legacy GitHub Models configuration

Do not create a GitHub token for the retired default endpoint. On startup, the
app migrates an existing GitHub setting that points to that endpoint to Ollama.
It leaves custom GitHub endpoints unchanged. For a new setup, choose Ollama or
OpenRouter.

### Default Models

| Provider | Default model |
|----------|--------------|
| OpenRouter | `nvidia/nemotron-3-ultra-550b-a55b:free` |
| Ollama | `llama3.2` |

## Database

All of the application's data lives in `data/finimpact.db`, which is a single SQLite file, so a backup or a reset is a matter of handling one file.

| Action | How |
|--------|-----|
| **Back up** | Copy `data/finimpact.db` |
| **Reset to sample data** | Delete the `.db` file — auto-recreated on startup |
| **View/edit data** | Use any SQLite client (e.g., DB Browser for SQLite) |

The tables are listed in [Architecture](../guide/architecture.md#database).

## Adding Labor Categories

Labor categories are plain rows in the `labor_categories` table, so you add one by inserting directly into SQLite:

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

The model's behavior is controlled by prompt constants, which you edit in `server/ai.ts`:

| Constant | Controls |
|----------|----------|
| `PARSE_INTENT_PROMPT` | How the LLM parses natural-language queries into `ScenarioOperation` JSON |
| `NARRATE_PROMPT` | How the LLM narrates engine results |
| `AGENTIC_SYSTEM_PROMPT` | How the V3 agentic analysis behaves |

## Connecting Real Data

To use your own figures, replace the seed data in `seedSampleData()` in `server/db.ts` with actual project and staffing data, or build an import pipeline that reads your staffing and pricing workbook.

::: warning Seed Data & Tests
Changing `seedSampleData()` may break E2E tests that have hardcoded assertions against sample values.
:::

## Environment Variables

Settings come in two kinds, and each kind has its own place to be set:

- **LLM provider settings**, meaning the provider, model, endpoint, and credentials, live in the SQLite `config` table. You edit them in the Settings tab or through `PUT /api/config`, and they persist across restarts.
- **Deployment settings** come from environment variables.

| Variable | Purpose | Default |
|----------|---------|---------|
| `PORT` | Server port | `3000` (`3100` under Playwright E2E) |
| `HOST` | Bind address | `127.0.0.1` |
| `DB_PATH` | SQLite file location | `data/finimpact.db` |
| `CORS_ORIGIN` | Browser origin allowed to call the API when hosted or behind a proxy | Vite dev origins only |
| `TRUST_PROXY_HOPS` | How many reverse proxies sit in front of this process | `0` |
| `APP_API_TOKEN` | Shared secret for the `x-app-token` header on mutating routes and the AI scenario routes | a new random token at each startup, printed once to the console |

```bash
PORT=4000 npm start
```

Two provider credentials can also be supplied by environment variable, as a fallback that applies only when the config table holds no value: `GITHUB_TOKEN` (legacy GitHub Models only) and `OPENROUTER_API_KEY`.

The server does not load a `.env` file by itself, so although `.env.example` lists the variables, you must set them in your shell, container, or service manager before you start the server.

::: warning Deploying beyond localhost
`CORS_ORIGIN` and `TRUST_PROXY_HOPS` both need attention before you put this behind a reverse proxy, because a wrong `TRUST_PROXY_HOPS` value collapses every client into one rate-limit bucket. See [Security → CORS Configuration](security.md#cors-configuration) and [Reverse-Proxy Mode](security.md#reverse-proxy-mode-trust-proxy-hops) for the full reasoning.
:::
