# Contributing

Pull requests are welcome. For a large change, open an issue first. Follow the existing code style and add or update tests with your change.

## Check your change locally

```bash
npm run lint
npm run typecheck
npm run test:coverage
```

`npm run test:e2e` runs the Playwright browser tests against a temporary database. See [Testing](https://tafreeman.github.io/financial-scenario-engine/reference/testing).

## How changes are verified

One person maintains this repo with AI-assisted tooling (see [`CONTRIBUTORS.md`](CONTRIBUTORS.md)). With no second human reviewer, automated checks decide whether a change is correct. A red pipeline blocks merging.

- **On every push and PR:** ESLint, `typecheck:server`, `typecheck:client`, `test:coverage`, Playwright E2E, CodeQL, dependency review, a gitleaks secret scan, and `npm audit`.
- **Model behavior:** an eval harness in `server/evals/` grades how well the model turns questions into structured requests. CI checks the eval corpus without an API key. Scoring against a live model runs separately. See [Intent-Parsing Evals](https://tafreeman.github.io/financial-scenario-engine/reference/testing#intent-parsing-evals).
