# Endpoints

This page documents the request and response format of each endpoint. Routes that the [summary table](./index.md#endpoint-summary) marks as needing a token require the `x-app-token` authentication header, and the server rejects any request that omits it.

## Health

### <span class="http-method http-get">GET</span> `/api/health`

Returns a liveness indicator confirming that the server process is running and accepting requests.

**Response:**
```json
{ "status": "ok" }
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

After calls are made, `totals` accumulates the call, token, failure, and retry counts. The `byPurpose` field breaks the same counters down by call purpose (for example intent parsing versus narration), and `failuresByCode` tallies the typed failure codes, such as `invalid_json` and `timeout`.

---

## Dashboard

### <span class="http-method http-get">GET</span> `/api/dashboard`

Returns the portfolio-level summary statistics, along with the individual budget and burn rate figures for each project.

**Response:**
```json
{
  "total_budget": 4030000,
  "total_spent": 1250000,
  "total_remaining": 2780000,
  "monthly_burn": 185000,
  "blended_margin_pct": 28.5,
  "monthly_revenue": 258750,
  "headcount": 8,
  "projects": [
    {
      "id": 1,
      "name": "Alpha",
      "total_budget": 1250000,
      "spent_to_date": 450000,
      "monthly_burn": 62500,
      "months_remaining": 12.8,
      "status": "active"
    }
  ]
}
```

---

## Projects

### <span class="http-method http-get">GET</span> `/api/projects`

Returns every project together with its calculated burn rate, using the same calculation as the dashboard.

### <span class="http-method http-post">POST</span> `/api/projects`

Creates a new project from the request payload shown below.

**Request body:**
```json
{
  "name": "Delta",
  "total_budget": 500000,
  "spent_to_date": 0,
  "start_date": "2025-01-15",
  "end_date": "2025-12-31",
  "status": "active"
}
```

### <span class="http-method http-patch">PATCH</span> `/api/projects/:id`

Updates an existing project, and the request payload needs to contain only the fields being changed.

**Request body:**
```json
{
  "spent_to_date": 75000,
  "status": "active"
}
```

---

## Staffing

### <span class="http-method http-get">GET</span> `/api/staffing`

Returns the staffing assignments, with an optional query parameter for filtering by project.

**Query parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `project_id` | `number` | Filter by project ID |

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

### <span class="http-method http-delete">DELETE</span> `/api/staffing/:id`

Deactivates a staffing assignment, which is a soft delete: the record remains in the database and its `is_active` column is set to `0`.

---

## Rates

### <span class="http-method http-get">GET</span> `/api/rates`

Returns the labor category rate card, which holds the bill rate and the cost rate for each labor category.

**Response:**
```json
[
  {
    "id": 1,
    "name": "Senior Developer",
    "bill_rate": 225,
    "cost_rate": 165
  },
  {
    "id": 2,
    "name": "Mid-level Developer",
    "bill_rate": 175,
    "cost_rate": 120
  }
]
```

---

## Scenarios

### <span class="http-method http-post">POST</span> `/api/scenario/v2`

Runs a V2 scenario in three stages: the LLM parses the intent, the deterministic engine computes the result, and the server generates the narrative.

**Request body:**
```json
{
  "query": "What if we swap the Senior Dev for two Mid-level Devs on Alpha?"
}
```

**Response** (`V2Response`):
```json
{
  "engine": {
    "operation": { "action": "swap", "project": "Alpha", "..." : "..." },
    "project_name": "Alpha",
    "projects_involved": ["Alpha"],
    "current": { "labor": {}, "margin": {}, "budget": {} },
    "projected": { "labor": {}, "margin": {}, "budget": {} },
    "impact": {
      "cost_delta_monthly": -1950,
      "revenue_delta_monthly": -3250,
      "margin_delta_pct": -2.1,
      "headcount_delta": 1
    },
    "warnings": []
  },
  "narrative": "## Staffing Swap Analysis\n...",
  "model": "openai/gpt-4.1"
}
```

### <span class="http-method http-post">POST</span> `/api/scenario/v2/parse-only`

Parses a natural-language query into a structured `ScenarioOperation` and stops there, without executing the engine.

**Request body:**
```json
{
  "query": "Add 2 QA Engineers to Beta"
}
```

**Response:**
```json
{
  "operation": {
    "action": "add",
    "project": "Beta",
    "add": [{ "role": "QA Engineer", "count": 2 }]
  }
}
```

### <span class="http-method http-post">POST</span> `/api/scenario/v3`

Runs an agentic scenario (V3), in which the LLM explores several scenarios by repeatedly invoking the deterministic engine as a tool.

**Request body:**
```json
{
  "query": "Compare margin impact of adding a Senior Dev vs two Mid-level Devs to Alpha"
}
```

### <span class="http-method http-get">GET</span> `/api/scenarios`

Returns the query history, which is the list of scenarios that were previously executed, so that the client can display recent questions.

---

## Configuration

### <span class="http-method http-get">GET</span> `/api/config`

Returns the current configuration. Stored secrets are masked, so the response carries `github_pat_masked` and `openrouter_api_key_masked` (the first 4 and last 4 characters) in place of the raw values. It also carries `github_token_source`, which says where the effective GitHub token comes from without exposing it. The response keys vary with what is saved, and the values below are examples.

**Response:**
```json
{
  "llm_provider": "ollama",
  "model": "llama3.2",
  "ollama_endpoint": "http://localhost:11434/v1/chat/completions",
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
  "model": "llama3.2"
}
```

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

### <span class="http-method http-post">POST</span> `/api/import/excel/v2`

Behaves identically to V1 and returns the same preview, and it serves as a placeholder for a future full import.

See [Excel Import Module →](/excel/) for the implementation details.
