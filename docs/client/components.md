# Components

This page describes what each React component does and which API route it depends on, so you can find the right file before you change the interface.

## `App.tsx` (application shell)

The root component renders the header and the tab bar, then shows the content panel for the active tab. The four tabs are Dashboard, AI Analyst, Staffing and Settings, and the header shows the app name with the subtitle "Local + Cloud AI · Portable Edition".

---

## `Dashboard.tsx` (budget overview)

The dashboard fetches its data from `GET /api/dashboard` and shows four portfolio stat cards for total budget, monthly burn, blended margin and headcount. Headcount counts active staff only, so a removed assignment drops out of it.

Below the cards, the Project Budget Overview table gives each project its budget, amount spent, amount remaining, monthly burn and months left. Its Health column draws a bar for the share of the budget already spent, which turns amber above 60% and red above 80%, and adds a warning icon when fewer than 3 months of budget remain.

---

## `Chat.tsx` (AI Analyst)

The AI Analyst tab posts your question to `POST /api/scenario/v3` and renders the model's narrative as markdown (through `react-markdown`) next to the structured results.

- A text input with a submit button takes a free-form question.
- Four quick-query chips (Staffing Swap, Burn Rate Check, Extend + Stay in Budget, Improve Margin) each submit a prepared question in one click.
- Each scenario the model ran appears as an expandable accordion that renders its result with `ScenarioCards`.
- When the response's `narrative_check` lists unsupported figures, the view shows them under the analysis so you can check them against the engine's numbers.
- A history sidebar lists recent queries from `GET /api/scenarios`.

---

## `ScenarioCards.tsx` (structured results)

This component renders a `ScenarioResult` as a set of cards, and each section appears only under the condition listed here:

| Section | When shown |
|---------|-----------|
| Warning banners | Always (if `warnings` non-empty) |
| Impact delta cards | Mutation scenarios (`impact` present) |
| Before/after tables | Mutation scenarios (`current` + `projected`) |
| Current-state summary | Analysis-only results |
| Portfolio summaries | Multi-project results (`portfolio` present) |

---

## `StaffingView.tsx` (staffing)

The Staffing tab has two panels, one for the assignments and one for the labor rates that price them, so you can see the bill and cost rate of a role while you staff it.

### Panel 1: Staffing Table
- A table lists every active staffing assignment with its project, and a project filter narrows it to one project.
- A form adds a new assignment, with fields for the project, role, person name and hours per week.
- A Remove button on every row asks for confirmation, then deactivates the assignment (`DELETE /api/staffing/:id` sets `is_active = 0` rather than deleting the row).

### Panel 2: Rate Card
- A read-only table, fetched from `GET /api/rates`, lists the labor categories with their bill and cost rates.

---

## `SettingsPanel.tsx` (configuration)

| Control | Description |
|---------|-------------|
| LLM Provider toggle | Switch between `ollama`, `openrouter`, and `github` (retired) |
| API key / PAT input | Enter and save with masked display |
| Model selection | Change the active model name |
| Endpoint | Set the endpoint URL for the selected provider |
| Temperature and Max Tokens | Set the sampling temperature (0 to 1) and the response token limit for the AI Analyst (agent loop). Intent parsing and narration always run at temperature 0 |
| API Token | The app's `x-app-token` value, kept in the browser's local storage |
| Test Connection button | Runs a real AI Analyst query ("What is the current burn rate?") through `/api/scenario/v3`, so it calls the configured model |

The panel saves every change through `PUT /api/config`, and the server validates the submitted values against a strict schema before storing them, which rejects unknown keys and any cloud endpoint that is not HTTPS or resolves to a loopback or private-range address.
