# Contributing

Pull requests are welcome, and for a large change it helps to open an issue first, so that the approach can be agreed before you invest the time. Follow the existing code style, and add or update the relevant tests together with your change.

## Check your change locally

```bash
npm run lint
npm run typecheck
npm run test:coverage
```

`npm run test:e2e` runs the Playwright browser tests against a temporary database, so it never touches your own data. See [Testing](https://tafreeman.github.io/financial-scenario-engine/reference/testing) for the full list of suites.

## How changes are verified

One person maintains this repository with AI-assisted tooling (see [`CONTRIBUTORS.md`](CONTRIBUTORS.md)), and because there is no second human reviewer, automated verification decides whether a change is correct. Three checks must pass before a PR can merge, and the others report problems to fix without blocking the merge button.

- **Required to merge:** `ci` (ESLint, `typecheck:server`, `typecheck:client` and `test:coverage`), `e2e` (Playwright) and `npm audit`. On a PR, the audit runs only when a `package.json` or `package-lock.json` changes.
- **Also on every push to `main` and every PR:** CodeQL and a gitleaks secret scan. PRs also get a dependency review and, when a workflow changes, a lint of the workflow files with actionlint and zizmor.
- **Weakened checks:** a PR that lowers a coverage floor, skips a test, adds an exemption such as `eslint-disable`, loosens a tool setting, or edits a workflow gets the `weakens-check` label. Say why in the PR description, on a line that starts with `Weakened check:`. A missing reason is a warning until 2027-01-11, and from that date the check fails.
- **Model behavior:** an evaluation harness in `server/evals/` grades how well the model turns questions into structured requests. CI checks the evaluation corpus without an API key, while scoring against a live model runs separately. See [Intent-Parsing Evals](https://tafreeman.github.io/financial-scenario-engine/reference/testing#intent-parsing-evals).
