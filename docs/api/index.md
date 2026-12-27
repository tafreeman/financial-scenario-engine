# API Reference

The Express server exposes a REST API that covers everything the app does, and all endpoints return JSON.

## Base URL

::: code-group

```bash [Production]
http://127.0.0.1:3000/api
```

```bash [Development]
http://localhost:5173/api  # Vite proxies /api to 127.0.0.1:3000
```

:::

## Authentication

Routes that change data, call the AI or take an Excel upload need the app's API token in the `x-app-token` header, and a missing or wrong token returns `401`. Read-only `GET` routes do not need it, and the summary table below marks the routes that do. The token is the value of `APP_API_TOKEN` if you set that variable, otherwise a new random token that the server prints at startup (see [Getting Started](../guide/getting-started.md#first-run-paste-the-api-token)).

```bash
curl -X POST http://127.0.0.1:3000/api/scenario/v2 \
  -H "Content-Type: application/json" \
  -H "x-app-token: <token>" \
  -d '{"query": "Add 2 QA Engineers to Beta"}'
```

## Error Handling

Error responses have this shape, where `error` is a message you can show to a user:

```json
{
  "error": "Human-readable error message"
}
```

A `400` for an invalid request body also has `details`, a list of the fields that failed. A `422` from intent parsing adds `code` and `clarification` (see [Endpoints](./endpoints.md)).

| Status | Meaning |
|--------|---------|
| `400` | A field, id or query parameter is missing, invalid or unknown, or the uploaded file could not be read |
| `401` | The `x-app-token` header is missing or wrong |
| `404` | No project has that id (`PATCH /api/projects/:id`) |
| `413` | The Excel file is larger than 10 MB |
| `422` | The question could not be turned into a scenario, or the scenario could not run |
| `429` | A rate limit was reached |
| `500` | The scenario failed on the server. The cause is in the server's console, not in the response |
| `504` | A `/api/scenario/v3` run passed its 90-second limit |

## Rate Limits

Limits are counted per client IP address. Every `/api` route shares a limit of 300 requests per minute, and the three `POST /api/scenario/*` routes also share a limit of 10 per minute, because one V3 question can make several paid model calls. Behind a reverse proxy, set `TRUST_PROXY_HOPS` so that clients are told apart (see [Security](../reference/security.md#reverse-proxy-mode-trust-proxy-hops)).

## Endpoint Summary

| Method | Path | Description | Token |
|--------|------|-------------|:-----:|
| <span class="http-method http-get">GET</span> | `/api/health` | Health check |  |
| <span class="http-method http-get">GET</span> | `/api/telemetry/llm` | In-process LLM call counters (calls, tokens, retries, failures by typed code; no content) |  |
| <span class="http-method http-get">GET</span> | `/api/dashboard` | Summary stats + project list |  |
| <span class="http-method http-get">GET</span> | `/api/projects` | Projects with burn rate |  |
| <span class="http-method http-post">POST</span> | `/api/projects` | Add project | Yes |
| <span class="http-method http-patch">PATCH</span> | `/api/projects/:id` | Update project | Yes |
| <span class="http-method http-get">GET</span> | `/api/staffing` | Staffing list |  |
| <span class="http-method http-post">POST</span> | `/api/staffing` | Add staffing assignment | Yes |
| <span class="http-method http-delete">DELETE</span> | `/api/staffing/:id` | Deactivate staffing | Yes |
| <span class="http-method http-get">GET</span> | `/api/rates` | Labor rate card |  |
| <span class="http-method http-get">GET</span> | `/api/models` | Model list for the Settings picker (GitHub Models catalog, or a fixed fallback list) |  |
| <span class="http-method http-post">POST</span> | `/api/scenario/v2` | Run V2 scenario | Yes |
| <span class="http-method http-post">POST</span> | `/api/scenario/v2/parse-only` | Parse intent only | Yes |
| <span class="http-method http-post">POST</span> | `/api/scenario/v3` | Run V3 agentic scenario | Yes |
| <span class="http-method http-get">GET</span> | `/api/scenarios` | Query history |  |
| <span class="http-method http-get">GET</span> | `/api/config` | Get config (secrets masked) |  |
| <span class="http-method http-put">PUT</span> | `/api/config` | Update config | Yes |
| <span class="http-method http-post">POST</span> | `/api/import/excel` | Upload Excel workbook (v1) | Yes |
| <span class="http-method http-post">POST</span> | `/api/import/excel/v2` | Upload Excel workbook (v2) | Yes |

See [Endpoints →](./endpoints) for the request and response format of each route.
