# Testing

The project is tested in three layers. Vitest unit tests cover the engine, the server and pure client logic, Playwright end-to-end tests drive the running app, and evals measure how a live model handles the parts no unit test can reach.

## Unit Tests (Vitest)

Vitest runs every test file that matches `server/**/__tests__/**/*.test.ts` or `client/src/**/__tests__/**/*.test.ts` (see [`vitest.config.ts`](../../vitest.config.ts)), and a test file anywhere else never runs. That covers the calculation engine in `server/engine/`, the server routes, the AI client and evals in `server/`, and pure client-side logic such as `client/src/components/provider-config.ts`. There is no DOM test setup, so React components are not unit-tested and the Playwright suite covers them instead.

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

The engine tests live in `server/engine/__tests__/`, one file per engine module plus a few that exercise `executeScenario()` as a whole:

| Test file | Module covered |
|-----------|---------------|
| `labor.test.ts` | `labor.ts`: cost and revenue calculations |
| `budget.test.ts` | `budget.ts`: burn rate, exhaustion date |
| `margin.test.ts` | `margin.ts`: margin percentage, contribution |
| `evm.test.ts` | `evm.ts`: CPI, SPI, EAC, ETC, VAC, TCPI |
| `utilization.test.ts` | `utilization.ts`: utilization rate, effective bill rate |
| `scenarios.test.ts` | `scenarios.ts`: mutations and impact deltas |
| `narrative.test.ts` | `narrative.ts`: template output |
| `narrative-zero-delta.test.ts` | `narrative.ts`: changes that round to zero read as no change |
| `validation.test.ts` | `validation.ts`: `scenarioOperationSchema` |
| `executor-guards.test.ts` | `executor.ts` guard paths, which also exercise `matching.ts` and `portfolio.ts` |
| `executor-composite.test.ts` | `executor.ts` composite state threading and `portfolio.ts` aggregation |
| `executor-composite-replay.test.ts` | `executor.ts`: what a composite carries from one step to the next for timeline and cost changes |
| `executor-project-match.test.ts` | `executor.ts`: project name resolution, and new projects for unknown names |
| `evm-proxy.test.ts` | `executor.ts`: EVM proxy and spend-ratio wiring |
| `deterministic-asofdate.test.ts` | `executor.ts`: a pinned as-of date gives the same result on every run |
| `timezone-independence.test.ts` | `budget.ts` and `scenarios.ts`: dates come out the same in any time zone |
| `scenario-properties.test.ts` | `executor.ts`: rules that must hold for any portfolio, checked on inputs that fast-check generates |
| `goal-seeking.test.ts` | How `labor`, `margin`, `budget` and `scenarios` combine for goal-seeking what-if questions |

Several engine calculations read the current date when no as-of date is passed, so `deterministic-asofdate.test.ts` pins that date and checks that the same operation, snapshot and date produce the same budget gap, planned value and EVM indexes.

`server/__tests__/layer-contract.test.ts` keeps the engine separate from the rest of the app. It fails when an engine module imports anything except other engine modules and Zod, or when the client imports more than types from the engine.

### Coverage Scope

The coverage thresholds in [`vitest.config.ts`](../../vitest.config.ts) apply to all of `server/`, and `server/engine/`, the deterministic financial core, has its own higher set. Only the barrel file `server/engine/index.ts` and the test files are excluded. Server startup, workbook parsing and the live-model eval runs have no unit test, so they count as uncovered. In the engine, `executor.ts` and `portfolio.ts` count toward the thresholds, because tests such as `executor-guards.test.ts`, `evm-proxy.test.ts` and `deterministic-asofdate.test.ts` call `executeScenario()` the same way production does.

`npm run test:coverage` prints the current figures and fails when one drops below its threshold, and the CI workflow (`.github/workflows/deploy-pages.yml`) runs it on every push to `main` and every pull request against it. The React client has tests, but its coverage is not measured.

### Mutation Tests

Coverage shows which lines ran, not whether a test would notice if they were wrong. Once a month `.github/workflows/mutation.yml` runs [Stryker](https://stryker-mutator.io/), which plants small bugs in `server/engine/scenarios.ts` one at a time and counts how many the engine tests catch. That module works out every before and after figure in a what-if answer. The run fails when the score drops below `thresholds.break` in [`stryker.config.mjs`](../../stryker.config.mjs), and that floor should only go up.

Stryker is not in `package.json`. To run it locally, install it with the command from the workflow, then run `npx stryker run`. The report lands in `reports/mutation/mutation.html`.

## E2E Tests (Playwright)

The end-to-end tests drive the built app in a browser and call its API endpoints, which catches problems in the UI workflows and the Excel import that unit tests cannot see.

```bash
npm run test:e2e
```

Playwright's `webServer` config resets the test database, builds the client and starts the app on port `3100` before the specs run. The database is a dedicated file under the OS temp directory (`fse-e2e/finimpact-e2e.db`) that each run deletes and reseeds, so your own `data/finimpact.db` is never touched.

The AI Analyst spec (`ai-workflow.spec.ts`) is the exception to running against the real server. It uses `page.route()` to intercept `/api/scenario/v3` and return a scripted response, so it tests how the frontend handles that response shape and not the real parsing, engine or narration. The E2E environment has no LLM provider configured, and the [Intent-Parsing Evals](#intent-parsing-evals) below cover the AI boundary instead.

The E2E suite does not exercise `server/engine/` either. The Dashboard tests hit `/api/dashboard`, but that handler builds its summary from `server/db.ts` queries and its own arithmetic in `server/routes.ts`, so only Vitest covers the engine.

### First Run Setup

Playwright needs its browser binary once per machine:

```bash
npx playwright install --with-deps chromium
```

### Test Locations

| Directory | Coverage |
|-----------|----------|
| `tests/e2e/ui/` | UI workflow tests |
| `tests/e2e/excel/` | Excel import endpoint tests |

### Conventions

- Follow the Arrange, Act, Assert pattern.
- Do not use `page.waitForTimeout()`, because a hardcoded sleep makes a test slow and flaky.
- Do not pass `{ force: true }` to click actions, because it skips Playwright's actionability checks.
- Tests run against a database seeded fresh at the start of each run.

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

Unit tests cannot check whether a model understood a question, because that takes a live model call, so the project measures it with an eval instead. An eval runs a fixed set of labeled inputs against a real model and scores the result, and since models are not deterministic the result is an accuracy percentage across the set rather than a pass or fail per case.

The corpus in `server/evals/intent-corpus.json` covers every operation type (`swap`, `add`, `remove`, `rate_change`, `hours_change`, `timeline_extension`, `unexpected_cost`, `reallocation`, `burn_rate_check`, `margin_analysis`, `evm_analysis`, `what_if_composite`). It also includes ambiguous and out-of-scope queries paired with the fallback they should trigger, and an `adversarial` category of prompt-injection attempts, contradictory queries and trick questions. Some queries have more than one defensible reading, so those entries carry an `expectedAlternatives` array and the scorer takes the best match.

To run it locally with Ollama, the default provider:

```bash
npm run eval:intent
```

This needs a running Ollama server (`ollama serve`) and no token. If Ollama is down, the run says so and exits 0 without scoring anything. A run that does score exits 1 when action accuracy is below the threshold in `server/evals/eval-config.ts`.

To run it locally against OpenRouter:

```bash
OPENROUTER_API_KEY=<key> npm run eval:configure-openrouter && npm run eval:intent
```

The first command changes your app's own settings: it stores the key, the OpenRouter provider and model, and a 120-second model timeout in the database. To leave your app alone, set `DB_PATH` to another file for both commands.

How the runner works:

- It sends each query through the same `PARSE_INTENT_PROMPT` and `parseIntent()` that production uses. Output it cannot parse scores 0 as `invalid_json` or `invalid_operation`, matching the 422 that production would return, so a failed parse never counts as a success.
- Scoring has two parts, whether the action type matched exactly and how many fields matched the labels. Both aggregates divide by the full corpus size, so a transport error scores 0 and stays in the count.
- Model, provider and endpoint come from `getAiConfig()`, which reads the app's SQLite config table, so a model set in Settings shows up in the results.
- If the provider is unconfigured or a local Ollama does not answer, a plain local run exits cleanly, but a gated run (`EVAL_INTENT_GATED=1`, set by `.github/workflows/real-model-eval.yml`) fails, so CI cannot skip the accuracy gate without anyone noticing.
- With the `openrouter` provider, requests are paced (`OPENROUTER_EVAL_PACING_MS` in `run-intent-eval.ts`) to stay under OpenRouter's free-tier limit of 20 requests per minute. Pacing keys off the provider name, so it also applies to CI runs against NVIDIA NIM or Ollama Cloud.
- A failed non-2xx case records the numeric `httpStatus` next to `parseFailureCode`, so you can tell a 429 from a 401.

Each run writes its results to `server/evals/results/latest.json`, which git ignores, and the accuracy figure comes from the runner output rather than from this page.

`server/__tests__/intent-corpus.test.ts` checks the corpus itself as part of `npm test`, with no network. It checks that every entry is a valid `ScenarioOperation`, every action type is covered, ids are unique, the adversarial category is non-empty and the corpus meets its size floor, and the test holds the authoritative size.

### CI eval workflow

`.github/workflows/real-model-eval.yml` runs the eval on a nightly schedule, on labeled PRs and on manual dispatch. It first runs `npm run eval:choose-host` (`server/evals/choose-eval-host.ts`) to pick a host. Scheduled, labeled-PR and `endpoint: auto` runs use Ollama Cloud with `beam:cloud`, with no probe and no fallback, so a missing `OLLAMA_CLOUD_API_KEY` fails the run instead of scoring another host. Ollama Cloud draws on a paid plan's included usage, and NVIDIA NIM and OpenRouter are manual choices.

Every run then executes `npm run eval:configure-openrouter` before `npm run eval:intent`. In this codebase `openrouter` is the name for any OpenAI-compatible provider, not only OpenRouter the company. The config script always writes `llm_provider: "openrouter"`, and `server/ai.ts` always reads the credential from `OPENROUTER_API_KEY`, while the endpoint URL and the repository secret behind that variable change per host:

| How the workflow runs | Endpoint | Repository secret | Default model |
|-----------------------|----------|-------------------|---------------|
| Nightly `schedule`, labeled PR, or manual `endpoint: auto` or `ollama-cloud` | `https://ollama.com/v1/chat/completions` | `OLLAMA_CLOUD_API_KEY` | `beam:cloud` |
| Manual, `endpoint: nvidia-nim` | `https://integrate.api.nvidia.com/v1/chat/completions` | `NVIDIA_API_KEY` | `nvidia/nemotron-3-ultra-550b-a55b` |
| Manual, `endpoint: openrouter` | `https://openrouter.ai/api/v1/chat/completions` | `OPENROUTER_API_KEY` | `nvidia/nemotron-3-ultra-550b-a55b:free` |

The three endpoint URLs are fixed constants in the workflow, never free text, so choosing one does not widen the SSRF surface that `server/ssrf.ts` guards on `PUT /api/config`. To change the model on a manual run, use the `openrouter_model` input, which must suit the host that run uses. Scheduled runs have no model override.

OpenRouter's free tier allows 20 requests per minute, and 50 requests per day unless the account has bought $10 or more in credits (then 1,000 per day). See [OpenRouter's limits](https://openrouter.ai/docs/api-reference/limits). One eval run makes one LLM call per corpus entry, so a single run uses much of the 50-per-day budget, while NVIDIA NIM and Ollama Cloud have separate quotas.

## Narration Faithfulness (Advisory Judge)

The intent eval checks what goes into the engine, and this section covers what comes back out. When the app writes a prose summary of a scenario, the summary should be faithful, meaning it asserts nothing the engine's results do not support. Two checks look at that, a deterministic figure check in production and an advisory model judge offline.

The figure check runs on every model-written narrative. `server/narration-figures.ts` lists each `$` amount and `%` value in the prose that no number in the engine's results supports, within one unit of the last digit shown. Each one gets "(unverified)" after it in the text. `/api/scenario/v2` (with `use_llm_narrative`) and `/api/scenario/v3` return the list as `narrative_check: { checked, unsupported }`, and the chat view shows any unsupported figures under the AI analysis. It catches invented or mistyped figures but not direction flips (reporting that costs fell when they rose) or unsupported claims, which stay the judge's job. Its tests are `server/__tests__/narration-figures.test.ts` and `scenario-v3-narrative-check.integration.test.ts`.

Grading prose against a data structure is awkward with string matching, so the second check uses another model as the grader, a pattern called LLM-as-judge. The judge sees the `ScenarioResult` and the narrative and returns a verdict.

- The judge is `server/evals/faithfulness-judge.ts`. It validates its verdict against a strict Zod schema and returns typed failure codes, and the model call is injectable, so the judge's own unit tests never touch the network. Production request-handling code never imports this file.
- The runner is `npm run eval:faithfulness`, which needs a configured provider such as local Ollama. It runs representative operations through the real `executeScenario()` and `generateNarrative()` path at a fixed reference date and judges each narrative. Those narratives come from the fixed template in `server/engine/narrative.ts`, so the judge does not grade LLM-written prose (the AI Analyst tab's analysis, or `use_llm_narrative` on `/api/scenario/v2`). For that prose only the figure check above applies, and nothing checks direction or claims. No CI workflow runs the judge, and results land in `server/evals/results/faithfulness-latest.json`, which git ignores.

::: warning Advisory only
This judge gates nothing. It has not been calibrated against human-labeled data, so its precision and recall are unknown, and you should treat its output as a hint rather than evidence. The runner exits 0 whatever the verdicts are and exits 1 only when no case got a verdict at all, for example when the judge model cannot be reached. An unconfigured provider skips cleanly, or fails under `EVAL_FAITHFULNESS_GATED=1`, as the intent eval does. A pass/fail threshold may only be introduced by a deliberate calibration PR that follows the procedure documented in `server/evals/eval-config.ts`.
:::
