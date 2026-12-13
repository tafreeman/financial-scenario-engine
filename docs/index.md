---
layout: home
title: Financial Scenario Engine
---

<div class="console-hero">
  <div class="console-hero__content">
    <div class="console-hero__eyebrow">L3 · APPLIED</div>
    <h1 class="console-hero__title">Financial Scenario Engine</h1>
    <p class="console-hero__blurb">
      Deterministic TypeScript engine. The LLM turns your question into a
      validated operation and can narrate the result, while the engine
      does the calculations.
    </p>
    <div class="console-hero__actions">
      <a class="console-hero__btn console-hero__btn--primary" href="/financial-scenario-engine/guide/getting-started">
        Read the docs
      </a>
      <a class="console-hero__btn console-hero__btn--secondary" href="https://github.com/tafreeman/financial-scenario-engine" target="_blank" rel="noreferrer">
        View on GitHub
      </a>
    </div>
    <a class="console-hero__portfolio-link" href="https://tafreeman.github.io/tafreeman/" target="_blank" rel="noreferrer">
      part of the Console portfolio →
    </a>
  </div>
</div>

<div class="console-horizon-rule"></div>

<div class="vp-doc" style="max-width: 992px; margin: 0 auto; padding: 0 32px 96px;">

## What it is

`server/engine/` is a pure TypeScript engine that computes labor costs, margins, burn rates, earned value management (EVM), and staffing scenarios. Every number in a result comes from deterministic, testable code rather than from the language model.

- **Deterministic core:** the same inputs and as-of date produce the same outputs. The Vitest unit suites under `server/` cover that behavior, while the Playwright specs under `tests/` exercise the application around the engine rather than the engine itself.
- **The language model sits at the boundary, not inside it:** it reads your question and can write the summary, but every number in a result comes from the engine. The structured output it returns is re-checked against a Zod schema (`scenarioOperationSchema`) before the engine runs, and when the model writes the summary, a check lists any dollar or percentage figure in its prose that the engine's results do not contain.
- **Local-first:** all project data lives in a single local SQLite file (`data/finimpact.db`). The application sends no telemetry and collects no analytics, so nothing about your projects leaves the machine unless you configure a cloud LLM provider.
- **Portable:** the application runs on Node.js and ships a Windows launcher, so no cloud hosting is required to use it.

::: tip This site is static
Everything under this domain, including the <a href="/financial-scenario-engine/overview/" target="_self">Overview</a> tab in the nav above, is a pre-rendered static build with no backend attached. It is not a running instance of the application, because no live server sits behind it to query or modify, so using the application for real means running it locally (see [Getting Started](/guide/getting-started)).
:::

</div>
