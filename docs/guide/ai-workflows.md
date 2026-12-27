# AI Workflows

The application has two AI-assisted scenario flows, plus a deterministic fallback. In both flows the large language model (LLM) reads your question and decides *what* to compute, while the engine does the computing, so every financial figure comes from the engine. With model-written narration enabled, the prose around those figures is the model's own, and any `$` or `%` figure in that prose that the engine did not compute is marked "(unverified)" and listed in the response (`narrative_check`). The advisory faithfulness judge evaluates the remaining claims offline.

## Scenario Pipeline (V2) {#v2}

The API offers this path at `POST /api/scenario/v2`, and it runs as a single pass, whereas the AI Analyst tab uses [V3](#v3). The model turns your question into a structured operation, the engine computes the result, and the application then renders a summary. That summary comes from a fixed template by default, or from the model if you ask for it.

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

- `executeScenario()` makes no LLM calls, so the engine's output never depends on the model.
- Person names from the database are replaced with `Staff-N` in the context the model receives (see [Anonymization](#anonymization)).
- The same `ScenarioOperation`, portfolio data and as-of date produce the same `ScenarioResult`. The routes pass no as-of date, so time-dependent figures such as EVM planned value and the budget exhaustion date follow the current date.
- When LLM narration is off, which is the default, the summary comes from a markdown template (`generateNarrative()` in `server/engine/narrative.ts`).

## Agentic Analysis (V3) {#v3}

V3 uses tool calling: the model is given the engine as a callable tool (`run_scenario`) and decides for itself when to invoke it. That lets it work through several scenarios in one request, by computing a result, reading the exact engine numbers back, and then deciding what to try next, rather than committing to a single operation up front. Every number it reasons over still comes from the deterministic engine.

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

The model sits at the boundary of the system, outside the calculations, and every call that crosses that boundary is protected in the following ways:

- **Retries.** A failed call is attempted up to `LLM_MAX_RETRY_ATTEMPTS = 3` times, with exponential backoff and jitter, and a `Retry-After` header is honored but capped at 60 seconds. See `chatRequest()` in `server/ai.ts`.
- **Time limits.** Each attempt stops after 30 seconds unless you change `llm_timeout_ms` (see [Configuration](../reference/configuration.md#config-keys)), and an attempt that times out is not retried. A whole V3 request stops after 90 seconds with a `504`, and its tool-calling loop runs for at most 8 rounds.
- **Schema check on the model's output.** The model's JSON must pass `scenarioOperationSchema` (Zod) before the engine runs, and malformed or unknown fields are rejected rather than coerced. This validation applies to both the V2 parse path and the V3 tool-call path. See `server/engine/validation.ts`.
- **No silent no-ops.** The schema rejects an action that carries none of the payload its handler reads. A payload that names a role or person not on the roster returns a warning instead of an all-zero result (`server/engine/validation.ts`, `server/engine/scenarios.ts`).
- **SSRF and redirect guards.** A configured LLM endpoint is rejected if it resolves to a loopback or private-range address, including IPv4-mapped IPv6 forms (`server/ssrf.ts`). The one exception is the Ollama endpoint, which may be `localhost`. Outbound LLM requests set `redirect: "error"`, so an endpoint cannot redirect the request elsewhere (`chatRequest()`, `server/ai.ts`).
- **Logging and telemetry.** Each LLM call writes one structured JSON log line containing the request id, latency, retry count, token counts, and a failure code. It never logs prompts, queries, or financial content. A running tally kept in memory is exposed read-only at `GET /api/telemetry/llm`, and nothing is transmitted anywhere. See [Security](../reference/security.md).

## Parse-Only Mode

For debugging, or for previewing how a question will be interpreted, you can parse its intent without computing anything:

```bash
curl -X POST http://127.0.0.1:3000/api/scenario/v2/parse-only \
  -H "Content-Type: application/json" \
  -H "x-app-token: <token from the server console>" \
  -d '{"query": "What if we add 2 QA Engineers to Alpha?"}'
```

This returns the structured `ScenarioOperation` and stops there, so the engine is never invoked. The client has no parse-only call: `api.runScenarioV2(query, true)` in `client/src/api.ts` still runs the engine and only skips the narrative.

## LLM Providers

| Provider | Config key | Notes |
|----------|-----------|-------|
| Ollama (local) | `ollama` (default) | No key needed; requires a running Ollama server |
| OpenRouter | `openrouter` | Requires an API key (`openrouter_api_key` config key, or `OPENROUTER_API_KEY` env var). In this codebase `openrouter` means any OpenAI-compatible service with an `https` endpoint |
| GitHub Models API | `github` | Legacy. GitHub retired the service on 2026-07-30. See the callout below |

You can switch providers in the **Settings** tab, where all three appear, or by setting `llm_provider` through `PUT /api/config`, which writes the selection to the configuration table.

::: warning GitHub Models retirement (2026-07-30)
The default provider for a new database is `ollama`. Each time the application opens its database, `migrateRetiredGithubModelsDefault()` in `server/db.ts` switches a saved `llm_provider = "github"` to `ollama`, but only when `endpoint` is still the retired `models.github.ai` URL. A custom GitHub endpoint is left alone. The CI intent eval (`.github/workflows/real-model-eval.yml`) runs on Ollama Cloud by default. See [Intent-Parsing Evals](../reference/testing.md#intent-parsing-evals).
:::

### Default Models

| Provider | Default model |
|----------|--------------|
| GitHub | `openai/gpt-4.1` |
| OpenRouter | `nvidia/nemotron-3-ultra-550b-a55b:free` |
| Ollama | `llama3.2` |

## Anonymization

Before any context reaches a cloud LLM, `buildAnonymizedContextSnapshot()` in `server/db.ts` strips person names, which are the only personally identifiable information (PII) in this dataset:

```
Database row:     Jane Smith, Senior Developer on Alpha, 40 hrs/week
Context line:     Alpha | Senior Developer | Staff-1 | 40hrs/wk | Cost=$.../mo | ...
```

Project names, role names, and financial figures are not changed.

Three call sites build a snapshot, and all three anonymize it: the `POST /api/scenario/v2` and `POST /api/scenario/v2/parse-only` handlers in `server/routes.ts`, and `agenticScenario()` in `server/ai.ts`. Because `parseIntent()` receives the snapshot as a parameter rather than building it, those three sites are the ones to audit. See [ADR 003](../decisions/003-pii-anonymization.md).

This covers only what the application reads from the database, so a name you type is sent verbatim, and "remove Jane Smith from Alpha" transmits that name to the provider. Use a local provider if names must not leave the machine.

::: danger Do Not Modify
The anonymization function is privacy-critical. Do not modify `buildAnonymizedContextSnapshot()` in a way that could leak real names to external APIs.
:::
