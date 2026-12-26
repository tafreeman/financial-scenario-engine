> Moved here from the workspace-root `CLAUDE.md` §5 on 2026-07-28 so it loads only
> when working in this repo. Cross-repo coupling and `_audit/` conventions stay in the
> workspace-root file.

# financial-scenario-engine (FSE)

**No AGENTS.md or `.cursorrules`** — and `.claude/` is gitignored here, so agent config must go at the repo root (this file) to be tracked. The closest house rules are `CONTRIBUTING.md`, `server/engine/README.md` (five design principles), and three ADRs in `docs/decisions/`.

Local-first TypeScript "what-if" simulator for project financials. Defining constraint: an LLM may only parse intent and write prose — every dollar figure comes from a pure, DB-free engine in `server/engine/`, and the model's structured output is re-validated against a Zod schema before the engine executes it.

```bash
npm run install:all      # root + client (does NOT install docs/)
npm run dev              # server 127.0.0.1:3000 + Vite 5173 proxying /api
npm run lint             # npx eslint .
npm run typecheck        # typecheck:server (tsc -p tsconfig.json) && typecheck:client
npm run test:coverage    # vitest run --coverage — the blocking gate
npm exec vitest -- run server/engine/__tests__/labor.test.ts     # single test file
npm exec vitest -- run server/__tests__/intent-corpus.test.ts -t "<name>"   # single test case
npm exec playwright -- test tests/e2e/ui/app.spec.ts             # runs against a temp DB, never data/finimpact.db
npm run build            # client ONLY (cd client && tsc -b && vite build)
npm start                # tsx server/index.ts
cd docs && npm ci && npm run build                       # VitePress site
```

**Architecture:** `server/engine/` is synchronous, pure, and forbidden from importing `server/db.ts`; the single sanctioned crossing is `loadPortfolioSnapshot()` in `server/loaders.ts`. Two AI control flows share one trust boundary — V2 single-pass (`parseIntent → ScenarioOperation → executeScenario → generateNarrative`) and V3 agent loop (`agenticScenario()` exposes the engine as a `run_scenario` tool, `MAX_ITERATIONS = 8`) — and **both** re-validate model JSON against `scenarioOperationSchema` before execution; invented fields are rejected, not coerced, and an action carrying none of its handler's payload is refused so it cannot execute as a silent no-op. Provider selection is one runtime seam, `getAiConfig()` in `server/ai.ts`, reading the SQLite `config` table and the `PROVIDERS` table beside it (keys, defaults, credential, auth header); `"openrouter"` is this codebase's name for a **generic OpenAI-compatible provider with a config-writable endpoint** — CI drives NVIDIA NIM and Ollama Cloud through it by changing only the URL and the secret behind `OPENROUTER_API_KEY`. `requireAppToken` (`server/auth.ts`, `x-app-token`, `timingSafeEqual`) guards every mutating route and all three scenario routes. Three frontends build from one checkout and the Pages site is composed from two of them (VitePress at root, Vite overview under `/overview/`) by the workflow, not by any npm script. `server/evals/` runs a labeled corpus through production's **own** prompt and `parseIntent()` — imported, not reimplemented.

**Gotchas:**

- **There is no `ci.yml`.** The blocking gate is a job literally named `ci` inside `.github/workflows/deploy-pages.yml` ("CI and Deploy GitHub Pages"). Branch protection on `main` requires contexts `ci`, `e2e`, `npm audit` — CodeQL, secret-scan, dependency-review and real-model-eval are *not* required.
- `vitest.config.ts` has two sets of coverage thresholds: one for all of `server/` and a higher one for `server/engine/**`. Only the engine's barrel `index.ts` and the tests are excluded. Engine files count in both sets, and uncovered code there fails the engine's own set even when the rest of `server/` makes up for it. `client/` is not measured.
- Vitest's include globs are `server/**/__tests__/**/*.test.ts` and `client/src/**/__tests__/**/*.test.ts`. A test in `tests/`, in `client/` outside `src/`, or beside its source silently never runs. The client glob is for pure logic only (no React, no DOM): there is no jsdom or Testing Library, so a test that mounts a component cannot run. That is why the provider-to-config mapping lives in `client/src/components/provider-config.ts`.
- `vitest.config.ts` pins `APP_API_TOKEN` and `DB_PATH=":memory:"` at **config** level, not in a setup file, because `server/auth.ts` reads the token once at module load. Moving them breaks the auth test and lets tests hit the real dev DB.
- `npm run test:e2e` runs the server against `E2E_DB_PATH` (`<os tmpdir>/fse-e2e/finimpact-e2e.db`), passed as `DB_PATH` in `playwright.config.ts`'s `webServer.env`. Until 2026-09-23 it deleted the real `data/finimpact.db` instead, and did so once for real. `tests/e2e/reset-e2e-db.ts` now deletes only the e2e file and refuses when `DB_PATH` names anything else or a path falls inside `data/`; `server/__tests__/e2e-db-reset.test.ts` pins all three. Keep the `DB_PATH` entry in `webServer.env`. `webServer.command` chains `npm run e2e:reset-db && npm run build && npm run start` with `&&` because the old globalSetup ran after the server had opened the file (EBUSY/EPERM on Windows); the rationale is in the reset script's header, not the README. Local Windows runs are flaky; the ubuntu `e2e` job is the real gate.
- The E2E token `"e2e-app-token"` is duplicated in three places that must stay identical: `playwright.config.ts` webServer env, its `extraHTTPHeaders`, and `tests/e2e/auth-state.json`. The same config sets `FSE_DISABLE_GH_TOKEN: "1"` so a machine with `gh` authenticated doesn't change asserted Settings copy.
- Every `package-lock.json` needs its own `npm audit` leg. `docs/` was unaudited until 2026-07-25, which is how a HIGH postcss advisory (GHSA-r28c-9q8g-f849) sat open on main while the required check stayed green. The **client** leg audits production dependencies only (`--omit=dev`) since 2026-10-04: Tailwind 3 pulls in `braces` (GHSA-vfj7-8cjw-p6xm, no patched release) at build time only. Restore the full audit after the Tailwind 4 migration.
- `server/evals/intent-corpus.json` is schema-gated by an **offline** unit test in the normal suite (valid ScenarioOperation, unique ids, all 12 action types, non-empty adversarial category, ≥40 entries) — trimming it breaks `npm test` with no network involved.
- The live-model eval needs the `run-live-eval` label on a PR. Its host is chosen at run time by `server/evals/choose-eval-host.ts`: **Ollama Cloud** (`beam:cloud`, secret `OLLAMA_CLOUD_API_KEY`; it bills a paid plan's included usage) for scheduled, labeled-PR and `auto` runs, with no fallback; NVIDIA NIM's free tier and OpenRouter's free tier only when a manual run names them. The env var is `OPENROUTER_API_KEY` regardless of host.
- `server/db.ts`'s seeded default provider migrated from `github` to `ollama` in PR #60 (merged 2026-07-29, ahead of GitHub Models' 2026-07-30 retirement) — the `real-model-eval.yml` workflow's own header comment still claims this default is unchanged/`github`; that comment is now stale. Verify the live default in `server/db.ts` directly rather than trusting workflow comments. The seeded default is an owner-gated product decision either way — do not change it in passing.
- `eslint.config.js` ignores `**/*.js` and `server/engine/__tests__/**` (engine tests are unlinted); `no-explicit-any` is `error` on both halves (server and client blocks).
- `tsconfig.playwright.json` exists but **nothing** references it — no npm script, no CI step. E2E type errors surface only when Playwright runs.
- `server/import/excel/v2/` holds no source files; `handleExcelImportV2` is an alias re-export of V1 (`server/import/excel/index.ts:3`), so both endpoints are the same preview-only path.
