# Financial Scenario Engine

[![CI / Deploy](https://github.com/tafreeman/financial-scenario-engine/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/tafreeman/financial-scenario-engine/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Docs:** [tafreeman.github.io/financial-scenario-engine](https://tafreeman.github.io/financial-scenario-engine/) · **Static overview page:** [/overview/](https://tafreeman.github.io/financial-scenario-engine/overview/) (a picture of the app, not a running copy)

A local web app that answers "what if" questions about project budgets and staffing. Tested code does all the math. An optional AI model only reads your question and writes a summary.

> Built with AI-assisted development. See [`CONTRIBUTORS.md`](CONTRIBUTORS.md) for tooling and attribution.

## Who it is for

- **Project and delivery managers** who staff projects with people billed at hourly rates. They want to see what a staffing change does to cost, margin, and budget before they make it.
- **Developers** who want a working example of keeping a large language model (LLM, the kind of AI model behind chat tools) out of the calculation path.

Use it when you want quick, repeatable answers on your own machine. It is not a multi-user system, and it cannot load your real data yet (see [Limitations](#limitations-and-known-gaps)).

## What it does

- **Dashboard.** Shows each project's budget, spend, and burn rate (how much the project spends each month).
- **Plain-English questions (AI Analyst tab).** You type a question. The AI turns it into a structured request. The calculation engine runs it and returns the numbers. The engine handles 12 kinds of request:
  - staffing changes: swap people, add people, remove people, change someone's hours
  - rate changes: a new bill rate or cost rate for a role
  - schedule and cost changes: extend the end date, add a one-time or recurring cost, move staff from one project to another
  - checks: burn rate and budget runway (months of budget left), margin analysis (profit as a share of revenue), and earned value management (EVM, a standard way to compare planned work, finished work, and money spent)
  - combined what-ifs that chain several of the above
- **Staffing tab.** Add or remove staffing assignments, and view the labor rate card (the bill rate and cost rate for each role).
- **Settings tab.** Pick the AI provider and model, and paste the app's API token.
- **REST API.** Everything the app does is also available over HTTP, so scripts and other tools can call it. See the [API Reference](https://tafreeman.github.io/financial-scenario-engine/api/).
- **Excel preview.** An API endpoint reads an `.xlsx` file and returns its sheet names and the first 20 rows of up to 10 sheets. It does not save anything.

![AI Analyst tab: natural-language scenario query interface](docs/assets/ai-analyst-tab.png)

## How it works

```
┌─────────────────────────────────────────────────┐
│ Browser UI                                      │
│ React 19 + Vite + Tailwind                      │
│ Dashboard │ AI Analyst │ Staffing │ Settings    │
└──────────────────┬──────────────────────────────┘
                   │ REST API
┌──────────────────┴──────────────────────────────┐
│ Express Server                                  │
│  routes.ts   db.ts   ai.ts   import/excel/      │
│                      │                          │
│                      ▼                          │
│             server/engine/                      │
│     deterministic financial calculations        │
└───────────────┬───────────────────────┬─────────┘
                │                       │
                ▼                       ▼
      Local SQLite data           Optional LLM provider
        data/finimpact.db         Ollama or OpenRouter
```

1. You ask a question in plain English.
2. The LLM turns it into a structured request (JSON, a plain data format).
3. The server checks that request against a strict schema (a set of rules for allowed fields and values, written with the Zod library). Unknown fields are rejected, not guessed at.
4. The calculation engine in `server/engine/` computes every number. It never calls the LLM. The same input always gives the same output.
5. The app shows the engine's results. The LLM can also write a prose summary of them.

All project data lives in one local SQLite file (a database stored as a single file): `data/finimpact.db`. With a local Ollama model, nothing leaves your machine.

More detail: [Architecture](https://tafreeman.github.io/financial-scenario-engine/guide/architecture) and [AI Workflows](https://tafreeman.github.io/financial-scenario-engine/guide/ai-workflows).

## A real example

**Question:** *"What if we replace the Senior Developer on Project Alpha with two Mid-level Developers?"*

The AI turns that into this structured request. It is case `swap-001` in [`server/evals/intent-corpus.json`](server/evals/intent-corpus.json):

```json
{
  "action": "swap",
  "project": "Project Alpha",
  "remove": [{ "role": "Senior Developer", "count": 1 }],
  "add": [{ "role": "Mid-level Developer", "count": 2, "hours_per_week": 40 }]
}
```

Running that request through the real `executeScenario()` and `generateNarrative()` functions (`server/engine/executor.ts`, `server/engine/narrative.ts`), against the app's sample data for Project Alpha, gives this output word for word:

````markdown
## Impact Summary
This **Staffing Swap** on **Project Alpha** would result in a monthly cost increase of **$14,733**. Margin would improve by **1.0%** percentage points. Net headcount change: **+1**. Budget runway would reduce by **1.8 months**.

## Financial Delta
| Metric | Before | After | Change |
|--------|--------|-------|--------|
| Monthly Cost | $71,717 | $86,450 | +$14,733 |
| Monthly Revenue | $97,283 | $118,950 | +$21,667 |
| Margin % | 26.3% | 27.3% | +1.0% |
| Burn Rate / Mo | $71,717 | $86,450 | +$14,733 |
| Months Remaining | 10.7 | 8.8 | -1.8 |
| Headcount | 3 | 4 | +1 |
| FTE | 2.8 | 3.8 | +1.0 |

## Key Observations
- Cost increases but margin improves — the additional revenue outpaces the cost.
- Burn rate changes significantly (+20.5%) — monitor budget runway closely.
- Current margin of 26.3% is below typical target of 30%.

## Recommendation
Review the numbers above and assess alignment with project goals before making changes.
````

FTE means full-time equivalent (40 hours a week counts as 1.0). No LLM was involved in this output. It came from calling the two functions directly with three inputs: the request above, the sample data from `seedSampleData()` in `server/db.ts`, and a fixed "as of" date of `2026-04-15`. `executeScenario()` takes that date as its third argument. Without it, the engine uses today's date, so time-based figures such as "Months Remaining" will differ.

## Quick start

### What you need

- **Node.js 22 or newer** ([download](https://nodejs.org/)). `package.json` requires `>=22`, and CI (continuous integration, the automated checks GitHub runs on each change) uses Node 22.
- **For the AI features (optional), one of these:**
  - [Ollama](https://ollama.com/) running on your machine. This is the default provider. It needs no account or key.
  - An [OpenRouter](https://openrouter.ai/) API key. OpenRouter is a hosted model service. Model ids ending in `:free` cost nothing.

The Dashboard and Staffing tabs work with no AI provider at all.

### Install and run

```bash
git clone https://github.com/tafreeman/financial-scenario-engine.git
cd financial-scenario-engine
npm run setup   # installs server and client packages, then builds the client
npm start       # starts the server on http://127.0.0.1:3000
```

Open `http://127.0.0.1:3000` in your browser. On first start the app creates `data/finimpact.db` with sample data: 3 projects, 8 labor categories, and 8 staffing assignments. To reset, delete that file. The app recreates it on the next start.

**Windows shortcut:** double-click `start.bat`. On first run it installs packages and builds the client. Then it starts the server and opens your browser.

### Paste the API token

Saving settings and asking questions both need the app's API token. The token stops other programs on your machine from changing the app's settings.

1. Look in the terminal where the server started. It prints a block labeled `APP API TOKEN` with the token under it.
2. In the app, open **Settings**, paste the token into **API Token**, and click **Save**.

The browser remembers the token. The server makes a new token each time it starts, so paste it again after a restart. To keep one fixed token, set the `APP_API_TOKEN` environment variable when you start the server, for example `APP_API_TOKEN=pick-a-long-secret npm start`. When that variable is set, the server does not print the `APP API TOKEN` block. Paste the value you chose instead.

### Turn on the AI (optional)

**Ollama (local, the default):**

```bash
ollama pull llama3.2
ollama serve        # skip this if Ollama is already running
```

In **Settings**, choose **Ollama (Local)**. The default endpoint (the URL the app sends model requests to) is `http://localhost:11434/v1/chat/completions`. Click **Save**, then **Test Connection**. The test sends one real question through the AI, using the saved settings.

**OpenRouter (hosted):** in **Settings**, choose **OpenRouter**, paste your key, and click **Save**. The default model is `nvidia/nemotron-3-ultra-550b-a55b:free`.

Now open **AI Analyst** and ask a question, for example *"What if we swap the Senior Dev for two Mid-level Devs on Project Alpha?"*

### Development mode (live reload)

```bash
npm run install:all
npm run dev
# Server:     http://127.0.0.1:3000
# Client dev: http://localhost:5173 (passes /api calls to the server)
```

## Usage

### In the app

| Tab | What it does |
|-----|--------------|
| **Dashboard** | Portfolio overview: budget, spend, and monthly burn per project |
| **AI Analyst** | Ask questions in plain English. Each scenario the engine ran shows as a card with its numbers, followed by the AI's written analysis |
| **Staffing** | Add or remove staffing assignments; view the labor rate card |
| **Settings** | AI provider, model, endpoint, credentials, and the API token |

Example questions:

- *"What if we swap the Senior Dev for two Mid-level Devs on Project Alpha?"*
- *"Flag projects that will exhaust budget within 3 months"*
- *"Which labor categories are dragging margin down?"*

The AI Analyst tab needs a model that supports tool calling (also called function calling). The AI asks the engine for numbers through a tool, and can ask up to 8 times per question.

### Over the API

```bash
curl -X POST http://127.0.0.1:3000/api/scenario/v2 \
  -H "Content-Type: application/json" \
  -H "x-app-token: <token from the server console>" \
  -d '{"query": "What if we replace the Senior Developer on Project Alpha with two Mid-level Developers?"}'
```

The response has `engine` (the computed numbers) and `narrative` (a fixed-template summary). Add `"use_llm_narrative": true` to have the LLM write the summary instead. This route still needs a working AI provider, because the LLM reads the question. All endpoints are in the [API Reference](https://tafreeman.github.io/financial-scenario-engine/api/).

### Common commands

| Command | What it does |
|---------|--------------|
| `npm run setup` | Install server and client packages, then build the client |
| `npm start` | Run the server, which also serves the built client |
| `npm run dev` | Run server and client with live reload |
| `npm test` | Run unit tests (Vitest) |
| `npm run test:coverage` | Unit tests with coverage. This is the CI gate |
| `npm run test:e2e` | Browser tests (Playwright) against a temporary database |
| `npm run lint` / `npm run typecheck` | ESLint and TypeScript checks |
| `npm run eval:intent` | Score how well the configured model turns questions into requests |
| `npm run eval:faithfulness` | Advisory check of the template summaries (see Limitations) |

Test and eval details: [Testing](https://tafreeman.github.io/financial-scenario-engine/reference/testing).

## AI providers and integrations

| Provider | Setting value | Default model | Needs |
|----------|---------------|---------------|-------|
| Ollama | `ollama` (default) | `llama3.2` | Ollama running locally |
| OpenRouter | `openrouter` | `nvidia/nemotron-3-ultra-550b-a55b:free` | An API key, in Settings or in the `OPENROUTER_API_KEY` environment variable |
| GitHub Models | `github` | `openai/gpt-4.1` | GitHub retired this service on 2026-07-30. Do not set it up for new use |

Notes:

- **"openrouter" works with any OpenAI-compatible service.** The app treats it as a general hosted provider with an editable endpoint. The endpoint must use `https` and must not point to a private or local network address.
- **GitHub Models clean-up.** GitHub Models still shows in Settings. When the app opens its database, it switches a saved GitHub setting that still points at the retired GitHub endpoint over to Ollama. A GitHub setting with a custom endpoint is left alone.
- **What is sent to a provider.** Before project data goes to the model, the app replaces person names with labels such as `Staff-1`. Project names, role names, and financial figures are still sent. With local Ollama on `localhost`, nothing leaves your machine.
- **Safety at the model boundary.** Endpoint URLs are checked so the server cannot be tricked into calling internal hosts (an attack called server-side request forgery, or SSRF). Failed model calls are retried, with a longer wait before each new try. See [Reliability at the LLM Boundary](https://tafreeman.github.io/financial-scenario-engine/guide/ai-workflows#reliability-at-the-llm-boundary).

Other ways to use it:

- **REST API**, for scripts and other tools.
- **Docker.** A `Dockerfile` builds a server image that listens on port 3000 and keeps the database in `/app/data`. Its base image is Node 20, older than the Node 22 that `package.json` asks for.
- **GitHub Pages.** The docs site and a static overview page are published from this repo. Neither one runs the app. There is no server behind them.

Provider setup and environment variables: [Configuration](https://tafreeman.github.io/financial-scenario-engine/reference/configuration).

## Limitations and known gaps

- **Code does not check the AI's written analysis.** In the AI Analyst tab, the scenario cards come from the engine and are exact. The "AI Analysis" text under them is written by the model. Its prompt tells it to use only engine numbers, but nothing in the code checks the numbers in that text. Trust the cards over the prose. The same applies to the optional LLM summary from `/api/scenario/v2`.
- **The faithfulness eval is advisory only.** `npm run eval:faithfulness` uses a second model as a judge. Nobody has measured the judge against human-labeled answers, so its accuracy is unknown. Its verdicts never fail the run, and it does not run in CI. It exits with an error only when no case could be judged at all, for example when the model cannot be reached. Today it judges only the fixed-template summaries, not LLM-written text.
- **Sample data only.** There is no way to load real projects yet, other than editing the database or `seedSampleData()` in `server/db.ts`. The Excel endpoint only previews a file.
- **Single user, local.** There are no user accounts. One shared API token guards every change. Read-only routes need no token.
- **The token resets on restart** unless you set `APP_API_TOKEN`.
- **Limited editing in the UI.** You can add or remove staffing assignments, but not edit them.
- **Ollama endpoint rules.** Plain `http` is allowed only for `localhost`. An Ollama server on a private network address (for example `192.168.x.x`) is rejected.
- **Rate limit.** The AI scenario routes allow 10 requests per minute.
- **Dependency advisories.** CI fails only on high or critical `npm audit` findings. Moderate advisories in `glob`, pulled in through `exceljs`, are open. As of 2026-12-05, `npm audit` in the repo root also reports a critical advisory in `cross-spawn` 7.0.6, a development-only package that ESLint pulls in. Until the lockfile is updated, the root audit check fails.
- **Coverage scope.** CI's coverage thresholds (in `vitest.config.ts`) measure only `server/engine/`. The server routes, the AI client, and the React client have tests, but their coverage is not measured against a threshold.

## Project status

Version `0.1.0` (from `package.json`). Not published to npm. One person maintains it with AI-assisted tooling, and CI gates correctness. Every push and pull request to `main` runs lint, type checks, unit tests with coverage, and Playwright browser tests. The CI badge above shows the current result. The [Changelog and Roadmap](https://tafreeman.github.io/financial-scenario-engine/reference/changelog) lists planned work.

## More docs

| Topic | Where |
|-------|-------|
| Install options and first run | [Getting Started](https://tafreeman.github.io/financial-scenario-engine/guide/getting-started) |
| Architecture, data flow, database tables | [Architecture](https://tafreeman.github.io/financial-scenario-engine/guide/architecture) |
| AI pipelines, providers, anonymization | [AI Workflows](https://tafreeman.github.io/financial-scenario-engine/guide/ai-workflows) |
| Every API endpoint | [API Reference](https://tafreeman.github.io/financial-scenario-engine/api/) |
| Providers, environment variables, custom data | [Configuration](https://tafreeman.github.io/financial-scenario-engine/reference/configuration) |
| Unit tests, E2E tests, evals | [Testing](https://tafreeman.github.io/financial-scenario-engine/reference/testing) |
| Privacy, CORS, reverse proxies | [Security](https://tafreeman.github.io/financial-scenario-engine/reference/security) |
| Engine modules | [Engine](https://tafreeman.github.io/financial-scenario-engine/engine/) |
| React client | [Client](https://tafreeman.github.io/financial-scenario-engine/client/) |
| Excel preview | [Excel Import](https://tafreeman.github.io/financial-scenario-engine/excel/) |
| Design decisions | [`docs/decisions/`](docs/decisions/) |
| How to contribute | [`CONTRIBUTING.md`](CONTRIBUTING.md) |

The docs site is built with VitePress from `docs/` (`cd docs && npm ci && npm run build`). The overview page is built from `client/`. The workflow in [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) combines the two and deploys them on every push to `main`.

## License

[MIT](LICENSE)
