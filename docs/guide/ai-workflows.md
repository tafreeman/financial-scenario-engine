# AI Workflows

The app has two AI-assisted scenario flows, plus a deterministic fallback.

In both flows the large language model (LLM) reads your question and decides *what* to compute. The engine does the computing. Every financial figure comes from the engine. With model-written narration enabled, the prose around those figures is the model's own. Each response lists any `$` or `%` figure in that prose that the engine did not compute (`narrative_check`). The advisory faithfulness judge checks the rest offline.

## Scenario Pipeline (V2) {#v2}

The primary scenario path, and a single pass. The model turns your question into a structured operation, the engine computes the result, and the app renders a summary — from a fixed template by default, or from the model if you ask for it.

```mermaid
sequenceDiagram
    participant U as User
    participant R as Express Route
    participant AI as ai.ts (LLM)
    participant E as engine/executor
    participant N as narrative.ts

    U->>R: POST /api/scenario/v2
    R->>AI: parseIntent(query, context)
    Note over AI: Anonymized context<br/>No real names sent
    AI-->>R: ScenarioOperation JSON
    R->>E: executeScenario(operation)
    Note over E: Deterministic<br/>No LLM calls
    E-->>R: ScenarioResult
    R->>N: generateNarrative(result)
    N-->>R: Markdown prose
    R-->>U: V2Response { engine, narrative, model }
```

### Key Guarantees

- **Engine isolation** — `executeScenario()` never calls the LLM
- **Privacy** — Person names replaced with `Staff-N` before any cloud call
- **Determinism** — Same `ScenarioOperation` always produces the same `ScenarioResult`
- **Fallback narrative** — Template-based markdown when LLM narration is disabled

## Agentic Analysis (V3) {#v3}

V3 uses tool-calling: the model is given the engine as a callable tool (`run_scenario`) and decides for itself when to invoke it. That lets it work through several scenarios in one request — compute, read the exact engine numbers back, then decide what to try next — rather than committing to a single operation up front. Every number it reasons over still comes from the engine.

```mermaid
sequenceDiagram
    participant U as User
    participant R as Express Route
    participant AI as ai.ts (Agent Loop)
    participant E as engine/executor

    U->>R: POST /api/scenario/v3
    R->>AI: agenticScenario(query)
    Note over AI: Builds its own<br/>anonymized context
    loop Tool-calling loop
        AI->>E: run_scenario(operation)
        E-->>AI: ScenarioResult
    end
    AI-->>R: Final narrative + results
    R-->>U: Response with scenarios[]
```

## Reliability at the LLM Boundary

The model sits at the edge of the system, not in the critical path. Every call across that edge is hardened:

- **Retries.** Up to `LLM_MAX_RETRY_ATTEMPTS = 3` attempts, with exponential backoff and jitter. A `Retry-After` header is honored but capped at 60 seconds. See `chatRequest()` in `server/ai.ts`.
- **Schema check on the model's output.** The model's JSON must pass `scenarioOperationSchema` (Zod) before the engine runs. Malformed or unknown fields are rejected, not coerced. This applies to the V2 parse path and the V3 tool-call path. See `server/engine/validation.ts`.
- **No silent no-ops.** The schema rejects an action that carries none of the payload its handler reads. A payload that names a role or person not on the roster returns a warning, not an all-zero result (`server/engine/validation.ts`, `server/engine/scenarios.ts`).
- **SSRF and redirect guards.** A configured LLM endpoint is rejected if it resolves to a loopback or private-range address, including IPv4-mapped IPv6 forms (`server/ssrf.ts`). Outbound LLM requests set `redirect: "error"`, so an endpoint cannot redirect the request elsewhere (`chatRequest()`, `server/ai.ts`).
- **Logging and telemetry.** Each LLM call writes one structured JSON log line: request id, latency, retry count, token counts, and a failure code. It never logs prompts, queries, or financial content. A running tally kept in memory is exposed read-only at `GET /api/telemetry/llm`. Nothing is transmitted anywhere. See [Security](../reference/security.md).

## Parse-Only Mode

For debugging or UX preview, you can parse intent without computing:

::: code-group

```bash [cURL]
curl -X POST http://127.0.0.1:3000/api/scenario/v2/parse-only \
  -H "Content-Type: application/json" \
  -H "x-app-token: <token from the server console>" \
  -d '{"query": "What if we add 2 QA Engineers to Alpha?"}'
```

```typescript [api.ts]
const result = await runScenarioV2(
  "What if we add 2 QA Engineers to Alpha?",
  true // skipNarrative
);
```

:::

Returns the structured `ScenarioOperation` without executing the engine.

## LLM Providers

| Provider | Config key | Notes |
|----------|-----------|-------|
| Ollama (local) | `ollama` (default) | No key needed; requires a running Ollama server |
| OpenRouter | `openrouter` | Requires an API key (`openrouter_api_key` config key, or `OPENROUTER_API_KEY` env var). In this codebase `openrouter` means any OpenAI-compatible service with an `https` endpoint |
| GitHub Models API | `github` | Legacy. GitHub retired the service on 2026-07-30. See the callout below |

Switch providers in the **Settings** tab (all three appear there) or by setting `llm_provider` through `PUT /api/config`.

::: warning GitHub Models retirement (2026-07-30)
The default provider for a new database is `ollama`. Each time the app opens its database, `migrateRetiredGithubModelsDefault()` in `server/db.ts` switches a saved `llm_provider = "github"` to `ollama`, but only when `endpoint` is still the retired `models.github.ai` URL. A custom GitHub endpoint is left alone. The CI intent eval (`.github/workflows/real-model-eval.yml`) runs on Ollama Cloud by default. See [Intent-Parsing Evals](../reference/testing.md#intent-parsing-evals).
:::

### Default Models

| Provider | Default model |
|----------|--------------|
| GitHub | `openai/gpt-4.1` |
| OpenRouter | `nvidia/nemotron-3-ultra-550b-a55b:free` |
| Ollama | `llama3.2` |

## Anonymization

Before any context reaches a cloud LLM, `buildAnonymizedContextSnapshot()` in `server/db.ts` strips person names — the only personally identifiable information (PII) in this dataset:

```
Real data:        "Jane Smith — Senior Developer on Alpha"
Anonymized:       "Staff-1 — Senior Developer on Alpha"
```

Project names, role names, and financial figures are not changed.

Three call sites build a snapshot, and all three anonymize it: the `POST /api/scenario/v2` and `POST /api/scenario/v2/parse-only` handlers in `server/routes.ts`, and `agenticScenario()` in `server/ai.ts`. `parseIntent()` receives the snapshot as a parameter, so audit those three sites. See [ADR 003](../decisions/003-pii-anonymization.md).

This covers only what the app reads from the database. A name you type is sent verbatim: "remove Jane Smith from Alpha" transmits that name. Use a local provider if names must not leave the machine.

::: danger Do Not Modify
The anonymization function is privacy-critical. Do not modify `buildAnonymizedContextSnapshot()` in a way that could leak real names to external APIs.
:::
