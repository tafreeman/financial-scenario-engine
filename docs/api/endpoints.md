# Endpoints

This page documents the request and response format of each endpoint. Routes that the [summary table](./index.md#endpoint-summary) marks as needing a token require the `x-app-token` authentication header, and the server answers `401` to any request that omits it. Money and percentage figures come back at full precision, so the examples below are trimmed to two decimals.

## Health

### <span class="http-method http-get">GET</span> `/api/health`

Returns a liveness indicator confirming that the server process is running and accepting requests.

**Response:**
```json
{ "status": "ok", "timestamp": "2026-04-15T12:00:00.000Z" }
```

---

## Telemetry

### <span class="http-method http-get">GET</span> `/api/telemetry/llm`

Returns a read-only, in-process snapshot of LLM call accounting for the life of the current server process (`server/llm-telemetry.ts`). The counters reset on every restart because this is not a persisted metrics store, and the data is served locally, transmitted nowhere else, and never includes prompts, queries, or financial content.

**Response** (freshly started process, no LLM calls yet):
```json
{
  "processStartedAt": "2026-09-07T18:43:31.730Z",
  "totals": { "calls": 0, "tokensIn": 0, "tokensOut": 0, "failures": 0, "retries": 0 },
  "byPurpose": {},
  "failuresByCode": {}
}
```

After calls are made, `totals` accumulates the call, token, failure, and retry counts. The `byPurpose` field breaks the same counters down by call purpose (`intent`, `narration` or `agentic-step`), and `failuresByCode` tallies the typed failure codes, such as `timeout`, `http_error` and `transport_error`.

---

## Dashboard

### <span class="http-method http-get">GET</span> `/api/dashboard`

Returns the portfolio-level summary statistics, along with the individual budget and burn rate figures for each project.

**Response** (sample data, one of three projects shown):
```json
{
  "summary": {
    "totalBudget": 4030000,
    "totalSpent": 2035000,
    "totalRemaining": 1995000,
    "totalMonthlyBurn": 199983.33,
    "totalMonthlyRevenue": 273216.67,
    "blendedMargin": 26.8,
    "headcount": 8,
    "projectCount": 3
  },
  "projects": [
    {
      "id": 1,
      "name": "Project Alpha",
      "total_budget": 1250000,
      "spent_to_date": 485000,
      "remaining": 765000,
      "start_date": "2025-10-01",
      "end_date": "2026-09-30",
      "status": "active",
      "percent_complete": null,
      "monthly_burn": 71716.67,
      "months_left": 10.67
    }
  ]
}
```

`blendedMargin` is rounded to one decimal place. `months_left` is `0` for a project with no active staffing.

---

## Projects

### <span class="http-method http-get">GET</span> `/api/projects`

Returns every project together with its calculated burn rate, as an array with the same fields as `projects` in the dashboard response.

### <span class="http-method http-post">POST</span> `/api/projects`

Creates a new project from the request payload shown below. Only `name` is required. A new project starts with nothing spent and the status `active`, and you change either one with `PATCH /api/projects/:id`.

**Request body:**
```json
{
  "name": "Project Delta",
  "total_budget": 500000,
  "start_date": "2026-01-15",
  "end_date": "2026-12-31"
}
```

**Response:** the new project's id.
```json
{ "id": 4 }
```

Dates must be real calendar dates in `YYYY-MM-DD` form, with the start on or before the end. The server answers `400` to an invalid date, to a name that is already taken, and to any other field, including `spent_to_date` and `status`.

### <span class="http-method http-patch">PATCH</span> `/api/projects/:id`

Updates an existing project, and the request payload needs to contain only the fields being changed.

**Request body:**
```json
{
  "spent_to_date": 75000,
  "percent_complete": 20
}
```

You can change `name`, `total_budget`, `spent_to_date`, `status` and `percent_complete` (0 to 100). Any other field returns `400`, so a project's dates cannot be changed after it is created. An id that does not exist returns `404`.

**Response:**
```json
{ "ok": true, "updated": 1 }
```

---

## Staffing

### <span class="http-method http-get">GET</span> `/api/staffing`

Returns the staffing assignments, with an optional query parameter for filtering by project.

**Query parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `project_id` | `number` | Filter by project ID. A value that is not a positive whole number returns `400` |

The list includes removed assignments, which have `is_active` set to `0`. Each row carries `id`, `person_name`, `hours_per_week`, `is_active`, `project_name`, `project_id`, `labor_category`, `bill_rate`, `cost_rate`, `monthly_cost`, `monthly_revenue` and `margin` (a fraction, so `0.25` means 25%).

### <span class="http-method http-post">POST</span> `/api/staffing`

Adds a staffing assignment to a project, using the request payload shown below.

**Request body:**
```json
{
  "project_id": 1,
  "labor_category_id": 3,
  "person_name": "Jane Smith",
  "hours_per_week": 40
}
```

The two ids are required, and you find them with `GET /api/projects` and `GET /api/rates`. `person_name` is optional but cannot be blank, and `hours_per_week` defaults to 40 and can be at most 168. The response is the new assignment's id, as in `{ "id": 9 }`.

### <span class="http-method http-delete">DELETE</span> `/api/staffing/:id`

Deactivates a staffing assignment, which is a soft delete: the record remains in the database and its `is_active` column is set to `0`. The response is `{ "ok": true }`, also when no assignment has that id.

---

## Rates

### <span class="http-method http-get">GET</span> `/api/rates`

Returns the labor category rate card, highest bill rate first. `margin` is a fraction, so `0.26` means 26%.

**Response** (first two rows of the sample data):
```json
[
  {
    "id": 1,
    "name": "Lead Architect",
    "bill_rate": 285,
    "cost_rate": 210,
    "margin": 0.26
  },
  {
    "id": 2,
    "name": "Senior Developer",
    "bill_rate": 245,
    "cost_rate": 185,
    "margin": 0.24
  }
]
```

---

## Models

### <span class="http-method http-get">GET</span> `/api/models`

Returns the model list behind the GitHub Models picker in Settings. `source` is `catalog` when the list came from the live GitHub Models catalog, which needs a GitHub token, and `fallback` when it is the fixed list in `server/models-catalog.ts`. It does not list Ollama or OpenRouter models.

**Response** (first model only):
```json
{
  "models": [
    { "id": "openai/gpt-4.1", "name": "OpenAI GPT-4.1", "publisher": "OpenAI" }
  ],
  "source": "fallback"
}
```

---

## Scenarios

### <span class="http-method http-post">POST</span> `/api/scenario/v2`

Runs a V2 scenario in three stages: the LLM parses the intent, the deterministic engine computes the result, and the server generates the narrative.

**Request body:**
```json
{
  "query": "What if we replace the Senior Developer on Project Alpha with two Mid-level Developers?"
}
```

| Field | Type | Description |
|-------|------|-------------|
| `query` | `string` | Required. 1 to 2,000 characters |
| `use_llm_narrative` | `boolean` | Have the LLM write the summary instead of the template |
| `skip_narrative` | `boolean` | Return an empty `narrative`. Wins over `use_llm_narrative` |

**Response** (`V2Response`, sample data, shortened):
```json
{
  "engine": {
    "operation": { "action": "swap", "project": "Project Alpha", "..." : "..." },
    "timestamp": "2026-04-15T00:00:00.000Z",
    "project_name": "Project Alpha",
    "projects_involved": ["Project Alpha"],
    "current": { "labor": {}, "margin": {}, "budget": {} },
    "projected": { "labor": {}, "margin": {}, "budget": {} },
    "impact": {
      "cost_delta_monthly": 14733.33,
      "revenue_delta_monthly": 21666.67,
      "margin_delta_pct": 1.04,
      "headcount_delta": 1
    },
    "warnings": []
  },
  "narrative": "## Impact Summary\nThis **Staffing Swap** on **Project Alpha** ...",
  "model": "template",
  "tokensUsed": 0
}
```

`model` is `template` for the default summary, the model's name when the LLM wrote it, and empty with `skip_narrative`. An LLM-written summary also adds `narrative_check`, described under [`/api/scenario/v3`](#post-api-scenario-v3). See [Types](../engine/types.md#scenarioresult) for every field in `engine`.

When the question cannot be turned into an operation, the server answers `422` with a `code` and a suggestion for the user:

```json
{
  "error": "The model did not return valid scenario JSON.",
  "code": "invalid_json",
  "clarification": "Please rephrase the scenario using a supported operation such as ...",
  "details": "finish_reason=stop; content_length=212; ..."
}
```

| `code` | Meaning |
|--------|---------|
| `provider_unconfigured` | The selected provider has no credential |
| `provider_error` | The model could not be reached or answered with an error |
| `invalid_json` | The model's reply was not JSON |
| `invalid_operation` | The JSON was not an operation the engine supports |

### <span class="http-method http-post">POST</span> `/api/scenario/v2/parse-only`

Parses a natural-language query into a structured `ScenarioOperation` and stops there, without executing the engine. `query` is the only field, and failures return the same `422` body as `/api/scenario/v2`.

**Request body:**
```json
{
  "query": "Add 2 QA Engineers to Beta"
}
```

**Response** (the operation itself, with no wrapper):
```json
{
  "action": "add",
  "project": "Project Beta",
  "add": [{ "role": "QA Engineer", "count": 2, "hours_per_week": 40 }]
}
```

### <span class="http-method http-post">POST</span> `/api/scenario/v3` {#post-api-scenario-v3}

Runs an agentic scenario (V3), in which the LLM explores several scenarios by repeatedly invoking the deterministic engine as a tool. `query` is the only field.

**Request body:**
```json
{
  "query": "Compare margin impact of adding a Senior Dev vs two Mid-level Devs to Alpha"
}
```

**Response:**

| Field | Description |
|-------|-------------|
| `content` | The model's written analysis, in markdown |
| `scenarios_explored` | One [`ScenarioResult`](../engine/types.md#scenarioresult) per scenario the model ran |
| `model`, `tokensUsed` | The model's name and the total tokens for the request |
| `narrative_check` | `{ checked, unsupported }`: how many `$` and `%` figures the text holds, and which of them no explored scenario contains. Each unsupported figure also has "(unverified)" after it in `content` |
| `error` | Set when the provider is not configured or a model call failed |

Check `error` even on a `200` response, because a failed model call returns `200` with an empty `content`. A run that takes longer than 90 seconds returns `504`.

### <span class="http-method http-get">GET</span> `/api/scenarios`

Returns the query history, which is the list of scenarios that were previously executed, newest first, so that the client can display recent questions. Each entry has `id`, `query`, `response`, `model` and `created_at`.

**Query parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `limit` | `number` | How many entries to return. Defaults to 50, and anything above 500 is treated as 500. A value that is not a positive whole number returns `400` |

---

## Configuration

### <span class="http-method http-get">GET</span> `/api/config`

Returns the current configuration. Stored secrets are masked, so the response carries `github_pat_masked` and `openrouter_api_key_masked` (the first 4 and last 4 characters) in place of the raw values. It also carries `github_token_source`, which says where the effective GitHub token comes from without exposing it. The response keys vary with what is saved, and the values below are examples.

**Response:**
```json
{
  "llm_provider": "ollama",
  "ollama_model": "llama3.2",
  "ollama_endpoint": "http://localhost:11434/v1/chat/completions",
  "temperature": "0.2",
  "max_tokens": "2000",
  "github_token_source": "none"
}
```

### <span class="http-method http-put">PUT</span> `/api/config`

Updates the configuration, and the request must include the `x-app-token` authentication header. Unknown or invalid keys return `400`, and endpoint URLs are checked against the server-side request forgery (SSRF) rules in `server/ssrf.ts`.

**Request body:**
```json
{
  "llm_provider": "ollama",
  "ollama_endpoint": "http://localhost:11434/v1/chat/completions",
  "ollama_model": "llama3.2"
}
```

Send every value as a string, numbers included, and only the keys you want to change. Each provider has its own model and endpoint keys, listed in [Configuration](../reference/configuration.md#config-keys). The response is `{ "ok": true }`.

---

## Excel Import

### <span class="http-method http-post">POST</span> `/api/import/excel`

Accepts an uploaded Excel workbook and returns a preview of its sheets (V1), without writing anything to the database.

**Request:** `multipart/form-data` with field `file` containing a `.xlsx` binary.

**Response:**
```json
{
  "sheets": ["Staffing", "Budget", "Rates"],
  "preview": {
    "Staffing": [
      ["project", "role", "person", "hours_per_week"],
      ["Alpha", "Senior Developer", "Person 1", 40]
    ]
  }
}
```

**Limits:**
- Up to **10 sheets** previewed
- Up to **20 rows per sheet**
- Files up to **10 MB**; a larger one returns `413`

A missing file, a file that is not an Excel type, or one that cannot be parsed returns `400`.

### <span class="http-method http-post">POST</span> `/api/import/excel/v2`

Behaves identically to V1 and returns the same preview, and it serves as a placeholder for a future full import.

See [Excel Import Module →](/excel/) for the implementation details.
