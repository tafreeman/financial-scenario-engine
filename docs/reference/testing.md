# Testing

Three layers: unit tests (Vitest) for the engine, server, and pure client logic; end-to-end tests (Playwright) for the full app; and evals that measure the live model.

## Unit Tests (Vitest)

Vitest runs every test file that matches `server/**/__tests__/**/*.test.ts` or `client/src/**/__tests__/**/*.test.ts` (see [`vitest.config.ts`](../../vitest.config.ts)). That covers the calculation engine in `server/engine/`, the server routes, the AI client and evals in `server/`, and pure client-side logic such as `client/src/components/provider-config.ts`. A test file anywhere else never runs. There is no DOM test setup, so React components are not unit-tested; the Playwright suite covers them.

::: code-group

```bash [Run once]
npm test
# or
npx vitest run
```

```bash [Watch mode]
npx vitest
```

:::

### Test Coverage

| Test file | Module covered |
|-----------|---------------|
| `labor.test.ts` | `labor.ts` — cost/revenue calculations |
| `budget.test.ts` | `budget.ts` — burn rate, exhaustion date |
| `margin.test.ts` | `margin.ts` — margin percentage, contribution |
| `evm.test.ts` | `evm.ts` — CPI, SPI, EAC, ETC, VAC, TCPI |
| `utilization.test.ts` | `utilization.ts` — utilization rate, effective bill rate |
| `scenarios.test.ts` | `scenarios.ts` — mutations + impact deltas |
| `narrative.test.ts` | `narrative.ts` — template output |
| `validation.test.ts` | `validation.ts` — `scenarioOperationSchema` |
| `executor-guards.test.ts` | `executor.ts` guard paths — transitively covers `matching.ts` and `portfolio.ts` |
| `evm-proxy.test.ts` | `executor.ts` — EVM proxy/spend-ratio wiring |
| `deterministic-asofdate.test.ts` | `executor.ts` — deterministic date handling |
| `goal-seeking.test.ts` | Not a per-module file — checks that `labor`/`margin`/`budget`/`scenarios` combine correctly for goal-seeking-style what-if questions |

All tests are **deterministic** — no randomness, no time-dependent logic.

### Coverage Scope

The enforced coverage thresholds ([`vitest.config.ts`](../../vitest.config.ts)) apply to `server/engine/**`, the deterministic financial core. Only the barrel file `server/engine/index.ts` (a re-export) and the test files themselves are excluded. `executor.ts` and `portfolio.ts` count toward the thresholds; tests such as `executor-guards.test.ts`, `evm-proxy.test.ts`, and `deterministic-asofdate.test.ts` call `executeScenario()` the same way production does.

The thresholds live in `vitest.config.ts`. `npm run test:coverage` prints the current figures, and CI fails if one drops below its threshold. Code outside `server/engine/` (routes, the AI client, the client) has tests, but no coverage threshold.

## E2E Tests (Playwright)

End-to-end tests cover UI workflows and API endpoints.

```bash
npm run test:e2e
```

Most specs run against the real server and a freshly seeded SQLite database. That database is a dedicated file under the OS temp directory (`fse-e2e/finimpact-e2e.db`), which each run deletes and reseeds. Your own `data/finimpact.db` is not touched.

The AI Analyst flow (`ai-workflow.spec.ts`) is the exception. It uses `page.route()` to intercept `/api/scenario/v3` and return a scripted response, so it tests how the frontend handles a response shape, not the real parsing, engine, or narration. The E2E environment has no LLM provider configured. The AI boundary is covered by the [Intent-Parsing Evals](#intent-parsing-evals) below.

The E2E suite does not exercise `server/engine/`. The Dashboard tests hit `/api/dashboard`, but that handler builds its summary from `server/db.ts` queries and its own arithmetic in `server/routes.ts`. Only Vitest covers the engine.

Playwright auto-builds the client and starts the app server on port `3100` via the `webServer` config.

### First Run Setup

```bash
npx playwright install --with-deps chromium
```

### Test Locations

| Directory | Coverage |
|-----------|----------|
| `tests/e2e/ui/` | UI workflow tests |
| `tests/e2e/excel/` | Excel import endpoint tests |

### Conventions

- Follow **AAA pattern** (Arrange → Act → Assert)
- No `page.waitForTimeout()` (hardcoded sleeps)
- No `{ force: true }` on click actions
- Tests run against a fresh database (seeded on startup)

## Running Specific Tests

::: code-group

```bash [All unit tests]
npx vitest run
```

```bash [Single unit test file]
npx vitest run server/engine/__tests__/evm.test.ts
```

```bash [All E2E tests]
npm run test:e2e
```

```bash [Excel E2E only]
npx playwright test tests/e2e/excel/
```

```bash [UI E2E only]
npx playwright test tests/e2e/ui/
```

:::

## Intent-Parsing Evals

Unit tests cannot check whether a model understood a question. That takes a live model call, so it cannot run in the ordinary CI suite. An **eval** runs a fixed set of labeled inputs against a real model and scores the result. Models are not deterministic, so the result is an accuracy percentage across the set, not a pass or fail per case.

**Corpus:** `server/evals/intent-corpus.json` holds the labeled cases. They cover every operation type (`swap`, `add`, `remove`, `rate_change`, `hours_change`, `timeline_extension`, `unexpected_cost`, `reallocation`, `burn_rate_check`, `margin_analysis`, `evm_analysis`, `what_if_composite`). They also include ambiguous and out-of-scope queries paired with the fallback they should trigger, and an `adversarial` category: prompt-injection attempts, contradictory queries, and trick questions. Some queries have more than one defensible reading. Those entries carry an `expectedAlternatives` array, and the scorer takes the best match.

**Run it locally with Ollama (the default provider):**

```bash
npm run eval:intent
```

This needs a running Ollama server (`ollama serve`) and no token. If Ollama is down, every case fails with `provider_error` and the run exits 1. Any run also exits 1 when action accuracy is below the threshold in `server/evals/eval-config.ts`.

**Run it locally with OpenRouter:**

```bash
OPENROUTER_API_KEY=<key> npm run eval:configure-openrouter && npm run eval:intent
```

How the runner works:

- It sends each query through the same `PARSE_INTENT_PROMPT` and `parseIntent()` that production uses. Output it cannot parse scores 0 as `invalid_json` or `invalid_operation`, as production would return a 422. Nothing turns a failed parse into a plausible success.
- Scoring has two parts: whether the action type matched exactly, and how many fields matched the labels. Both aggregates divide by the full corpus size. A transport error scores 0 and stays in the count.
- Model, provider, and endpoint come from `getAiConfig()`, which reads the app's SQLite config table. A model set in Settings shows up in the results.
- If the provider is unconfigured, a plain local run exits cleanly. A gated run (`EVAL_INTENT_GATED=1`, set by `.github/workflows/real-model-eval.yml`) fails, so CI cannot silently skip the accuracy gate.
- With the `openrouter` provider, requests are paced (`OPENROUTER_EVAL_PACING_MS` in `run-intent-eval.ts`) to stay under OpenRouter's free-tier limit of 20 requests per minute. Pacing keys off the provider name, so it also applies to CI runs against NVIDIA NIM or Ollama Cloud.
- A failed non-2xx case records the numeric `httpStatus` next to `parseFailureCode`, so a 429 and a 401 can be told apart.

**Results:** `server/evals/results/latest.json`, written on each run and excluded from git. The accuracy figure comes from the runner output.

**Corpus integrity (CI):** `server/__tests__/intent-corpus.test.ts` runs in `npm test` with no network. It checks that every entry is a valid `ScenarioOperation`, every action type is covered, ids are unique, the adversarial category is non-empty, and the corpus meets its size floor. The test holds the authoritative size.

### CI eval workflow

`.github/workflows/real-model-eval.yml` runs the eval on a nightly schedule, on labeled PRs, and on manual dispatch. It runs `npm run eval:choose-host` (`server/evals/choose-eval-host.ts`) to pick a host. For scheduled, labeled-PR, and `endpoint: auto` runs, that is Ollama Cloud with `beam:cloud`, with no probe and no fallback. A missing `OLLAMA_CLOUD_API_KEY` fails the run instead of silently scoring another host. Ollama Cloud draws on a paid plan's included usage. NVIDIA NIM and OpenRouter are manual choices.

Every run then executes `npm run eval:configure-openrouter` before `npm run eval:intent`. **`openrouter` is this codebase's name for any OpenAI-compatible provider, not only OpenRouter the company.** The config script always writes `llm_provider: "openrouter"`, and `server/ai.ts` always reads the credential from `OPENROUTER_API_KEY`. The endpoint URL and the repository secret behind that variable change per host:

| How the workflow runs | Endpoint | Repository secret | Default model |
|-----------------------|----------|-------------------|---------------|
| Nightly `schedule`, labeled PR, or manual `endpoint: auto` or `ollama-cloud` | `https://ollama.com/v1/chat/completions` | `OLLAMA_CLOUD_API_KEY` | `beam:cloud` |
| Manual, `endpoint: nvidia-nim` | `https://integrate.api.nvidia.com/v1/chat/completions` | `NVIDIA_API_KEY` | `nvidia/nemotron-3-ultra-550b-a55b` |
| Manual, `endpoint: openrouter` | `https://openrouter.ai/api/v1/chat/completions` | `OPENROUTER_API_KEY` | `nvidia/nemotron-3-ultra-550b-a55b:free` |

The three endpoint URLs are fixed constants in the workflow, never free text, so choosing one does not widen the SSRF surface that `server/ssrf.ts` guards on `PUT /api/config`. To change the model on a manual run, use the `openrouter_model` input. It must suit the host that run uses. Scheduled runs have no model override.

OpenRouter's free tier allows 20 requests per minute, and 50 requests per day unless the account has bought $10 or more in credits (then 1,000 per day). See [OpenRouter's limits](https://openrouter.ai/docs/api-reference/limits). One eval run makes one LLM call per corpus entry, so a single run uses much of the 50-per-day budget. NVIDIA NIM and Ollama Cloud have separate quotas.

## Narration Faithfulness (Advisory Judge)

Before the judge, a deterministic check runs on every model-written narrative in production: `server/narration-figures.ts` lists each `$` amount and `%` value in the prose that no number in the engine's results supports, within one unit of the last digit shown. `/api/scenario/v2` (with `use_llm_narrative`) and `/api/scenario/v3` return it as `narrative_check: { checked, unsupported }`, and the chat view shows any unsupported figures under the AI analysis. It catches invented or mistyped figures, not direction flips or unsupported claims, which stay the judge's job. Tests: `server/__tests__/narration-figures.test.ts` and `scenario-v3-narrative-check.integration.test.ts`.

The intent eval checks what goes *into* the engine. This second eval checks what comes back *out*: when the app writes a prose summary of a scenario, does that prose match the numbers the engine actually computed? It looks for invented or mismatched figures, direction flips (reporting that costs fell when they rose), and claims the result doesn't support. The property has a standard name — **faithfulness**: the summary asserts nothing its source data doesn't support.

Grading prose against a data structure is awkward to do with string matching, so this eval uses a second model as the grader. That pattern is called **LLM-as-judge**. The judge is shown the `ScenarioResult` and the narrative, and returns a verdict.

- **Judge:** `server/evals/faithfulness-judge.ts`. Its verdict is validated against a strict Zod schema, and it returns typed failure codes. The model call is injectable, so the judge's own unit tests never touch the network. This file is eval-side only and is never imported by production request-handling code.
- **Runner:** `npm run eval:faithfulness` with a configured provider (for example, local Ollama). It runs representative operations through the real `executeScenario()` → `generateNarrative()` path at a fixed reference date, then judges each narrative. Those narratives come from the fixed template in `server/engine/narrative.ts`, so this eval does not judge LLM-written prose (the AI Analyst tab's analysis, or `use_llm_narrative` on `/api/scenario/v2`). Nothing in code checks the numbers in LLM-written prose; only the prompt asks the model to use engine numbers. It is not run by any CI workflow. Results land in `server/evals/results/faithfulness-latest.json` (gitignored).
- **ADVISORY ONLY — this judge gates nothing.** It has not been calibrated against human-labeled data, so how often its verdicts are correct is simply unmeasured — its precision and recall are unknown. Treat its output as a hint, not as evidence. The runner exits 0 regardless of the verdicts. It exits 1 only when no case got a verdict at all, for example when the judge model can't be reached. An unconfigured provider skips cleanly, or fails under `EVAL_FAITHFULNESS_GATED=1`, mirroring the intent eval. A pass/fail threshold may only be introduced by a deliberate calibration PR that follows the procedure documented in `server/evals/eval-config.ts`.
