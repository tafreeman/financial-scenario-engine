# Contributing

Pull requests are welcome, and for a large change it helps to open an issue first so the approach can be agreed before you invest the time. Follow the existing code style, and add or update tests together with your change.

## Check your change locally

```bash
npm run lint
npm run typecheck
npm run test:coverage
```

`npm run test:e2e` runs the Playwright browser tests against a temporary database, so it never touches your own data. See [Testing](https://tafreeman.github.io/financial-scenario-engine/reference/testing) for the full list of suites.

## How changes are verified

One person maintains this repo with AI-assisted tooling (see [`CONTRIBUTORS.md`](CONTRIBUTORS.md)), and because there is no second human reviewer, automated checks decide whether a change is correct. A red pipeline blocks merging, so every check below has to pass.

- **On every push and PR:** ESLint, `typecheck:server`, `typecheck:client`, `test:coverage`, Playwright E2E, CodeQL, dependency review, a gitleaks secret scan, and `npm audit`.
- **Model behavior:** an evaluation harness in `server/evals/` grades how well the model turns questions into structured requests. CI checks the evaluation corpus without an API key, while scoring against a live model runs separately. See [Intent-Parsing Evals](https://tafreeman.github.io/financial-scenario-engine/reference/testing#intent-parsing-evals).
