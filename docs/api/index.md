# API Reference

The Express server exposes a REST API. All endpoints return JSON.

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

Routes that change data or call the AI need the app's API token in the `x-app-token` header. Read-only `GET` routes do not. A missing or wrong token returns `401`. The token is `APP_API_TOKEN` if set, otherwise a new random token the server prints at startup. See [Getting Started](../guide/getting-started.md#first-run-paste-the-api-token). The summary table below marks token routes.

```bash
curl -X POST http://127.0.0.1:3000/api/scenario/v2 \
  -H "Content-Type: application/json" \
  -H "x-app-token: <token>" \
  -d '{"query": "Add 2 QA Engineers to Beta"}'
```

## Error Handling

Error responses have this shape, with a status code such as 400, 401, 404, or 500:

```json
{
  "error": "Human-readable error message"
}
```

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
| <span class="http-method http-get">GET</span> | `/api/config` | Get config (PAT masked) |  |
| <span class="http-method http-put">PUT</span> | `/api/config` | Update config | Yes |
| <span class="http-method http-post">POST</span> | `/api/import/excel` | Upload Excel workbook (v1) | Yes |
| <span class="http-method http-post">POST</span> | `/api/import/excel/v2` | Upload Excel workbook (v2) | Yes |

See [Endpoints →](./endpoints) for detailed request/response documentation.
