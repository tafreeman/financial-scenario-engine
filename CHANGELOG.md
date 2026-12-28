# Changelog

One entry per tag. Planned work is listed on the
[Changelog and Roadmap](https://tafreeman.github.io/financial-scenario-engine/reference/changelog)
page.

## Unreleased

Nothing yet.

## v0.2.0 - date set when tagged

This release changes some results. Scenarios that count partial months, change
several rates at once or combine several actions can give different numbers than
v0.1.0, because those calculations had bugs. Run a question again before you
compare it with an old answer.

### Before you upgrade

- Node.js 22 or later is required.
- GitHub Models has shut down. A database that still has the old default moves to
  Ollama at the next start, so check Settings if you want another provider.

### Added

- The app flags `$` and `%` figures in AI-written text that the engine did not compute.
- A scenario can name a project that does not exist. The engine models it with default values.
- OpenRouter is a provider option, with its own Settings panel.

### Changed

- The default provider is no longer GitHub Models, which was retired.

### Fixed

- A project name that only shares a word with another project ("Project Omega", "Project Zeta") is no longer resolved to it.
- Every matching rate or hours change is applied, not only the first, and a partial month uses the average month length.
- Scenarios that would change nothing are rejected and flagged.
- Composite scenarios take their "Before" state, merges and timeline extensions from the right steps.
- Month arithmetic uses UTC, and zero-denominator EVM ratios are reported as not computable.
- Server requests are time-limited, blocked redirects fail at once, and 500 errors hide internal detail.
- A scenario with an almost-zero burn rate reports the exhaustion date as `N/A` instead of failing.
- Negative amounts read as `-$1,234`, and a change that rounds to zero carries no sign.
- AI routes validate input strictly and check resolved DNS addresses against SSRF.

## v0.1.0 - 2026-07-09

First tagged release: the calculation engine, the React client, AI-assisted scenario
analysis, Excel preview and SQLite storage.
