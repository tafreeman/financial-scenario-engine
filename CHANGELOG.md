# Changelog

One entry per tag. Planned work is listed on the
[Changelog and Roadmap](https://tafreeman.github.io/financial-scenario-engine/reference/changelog)
page.

## Unreleased

On `main`, not yet tagged.

### Added

- The app flags `$` and `%` figures in AI-written text that the engine did not compute.
- A scenario can name a project that does not exist. The engine models it with default values.
- OpenRouter is a provider option, with its own Settings panel.

### Changed

- The default provider is no longer GitHub Models, which was retired.

### Fixed

- A project name that only shares a word with another project ("Project Omega", "Project Zeta") is no longer resolved to it.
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
