# Components

This page describes what each React component does and which API route it depends on, so you can find the right file before you change the interface.

## `App.tsx` — Application Shell

The root component, which renders the header and the tab bar and then shows the content panel for whichever tab is active.

**Tabs:** Dashboard · AI Analyst · Staffing · Settings

The header features the app logo with the emerald/navy brand palette and the subtitle *"Local + Cloud AI · Portable Edition"*.

---

## `Dashboard.tsx` — Budget Overview

Fetches its data from `GET /api/dashboard` and displays the following:

- **Summary stat cards** show the total budget, the amount spent, the amount remaining, and the monthly burn rate across the portfolio.
- **Blended margin** shows the margin percentage across all projects together with the monthly revenue that produces it.
- **Headcount** shows the total number of active staff, which excludes any assignment that has been deactivated.
- **Per-project cards** give each project its own card, with a progress bar that compares the amount spent against the budget.

Each project card shows:
- The project name and its current status
- The budget compared with the amount spent, displayed as a visual progress bar
- The monthly burn rate, which is the rate of spending per month
- The number of months remaining before the budget is exhausted

---

## `Chat.tsx` — AI Scenario Interface

Posts natural-language queries to `POST /api/scenario/v3` and renders the results as markdown narrative together with structured cards.

**Features:**
- A text input with a submit button for typing a question
- Quick-query chips that submit common scenarios in a single click:
  - *"Flag projects exhausting budget within 3 months"*
  - *"Show portfolio margin analysis"*
  - *"What if we add a Senior Dev to Alpha?"*
- Markdown narrative rendering through the `react-markdown` library
- Expandable scenario accordions that display their results with `ScenarioCards`
- A query history sidebar, which is populated from `GET /api/scenarios`

---

## `ScenarioCards.tsx` — Structured Result Display

Renders a `ScenarioResult` as a set of structured interface cards, and each section appears only under the condition listed here:

| Section | When shown |
|---------|-----------|
| Warning banners | Always (if `warnings` non-empty) |
| Impact delta cards | Mutation scenarios (`impact` present) |
| Before/after tables | Mutation scenarios (`current` + `projected`) |
| Current-state summary | Analysis-only results |
| Portfolio summaries | Multi-project results (`portfolio` present) |

---

## `StaffingView.tsx` — Staffing CRUD

The view is divided into two panels, one for the assignments themselves and one for the rates they are priced at:

### Panel 1: Staffing Table
- Lists every staffing assignment, grouped by project, so you can see who is allocated where at a glance
- A form for adding a new assignment, with fields for the project, role, person name, and hours per week
- A deactivate button on every row, which removes the assignment from active staffing

### Panel 2: Rate Card
- A read-only table of the labor categories with their bill and cost rates
- The rates are fetched from `GET /api/rates`

---

## `SettingsPanel.tsx` — Configuration

| Control | Description |
|---------|-------------|
| LLM Provider toggle | Switch between `ollama`, `openrouter`, and `github` (retired) |
| API key / PAT input | Enter and save with masked display |
| Model selection | Change the active model name |
| Endpoint | Set the Ollama or OpenRouter URL |
| API Token | The app's `x-app-token` value, kept in the browser |
| Connection test button | Verify the configured provider works |

The panel saves every change through `PUT /api/config`, and the server validates the submitted values against a schema before storing them.
