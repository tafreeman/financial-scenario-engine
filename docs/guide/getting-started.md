# Getting Started

## Prerequisites

You need Node.js to run the application, and everything else is optional because it only affects the AI features. Without an AI provider configured you cannot ask questions in plain English, although the remainder of the application still works.

- **Node.js 22 or newer** ([download](https://nodejs.org/)), which is the minimum version that `package.json` declares as `"engines": { "node": ">=22" }`.
- **Optional:** [Ollama](https://ollama.com/), which runs a model on your own machine and is the default provider. On the default `localhost` endpoint nothing is sent to a cloud service, but if you point `ollama_endpoint` at a hosted instance, your data does leave your machine.
- **Optional:** an [OpenRouter](https://openrouter.ai/) API key, which gives you access to hosted models, and model identifiers ending in `:free` cost nothing to use.

## Installation

### Option A: Double-click (Windows)

1. Double-click `start.bat`.
2. On the first run it installs the required packages and builds the client, which takes a few minutes, so expect a delay before anything appears in the browser.
3. Once the build finishes, your default browser opens to `http://127.0.0.1:3000`.

::: warning Node version message
If Node is missing, `start.bat` prints "Requires Node.js 18+", but that message is outdated because the actual minimum is Node.js 22.
:::

### Option B: Manual (any OS)

```bash
git clone https://github.com/tafreeman/financial-scenario-engine.git
cd financial-scenario-engine
npm run setup   # installs root + client packages, then builds the client
npm start       # serves the app on http://127.0.0.1:3000
```

`npm run setup` runs `npm run install:all && npm run build`. Unlike `start.bat`, the `npm start` command does not open a browser automatically, so you open `http://127.0.0.1:3000` yourself.

### Option C: Development (live reload)

```bash
npm run install:all
npm run dev
# Server: http://127.0.0.1:3000
# Client dev: http://localhost:5173 (passes /api calls to 127.0.0.1:3000)
```

## First run: paste the API token

Saving settings, changing staffing and asking questions all require the application's API token, which the client sends in the `x-app-token` authentication header, while reading data such as the Dashboard and Staffing lists does not.

1. In the terminal where the server started, find the block labeled `APP API TOKEN`, where the token itself appears on the line directly beneath the label.
2. In the application, open **Settings**, paste the token into the **API Token** field, and click **Save Settings**, after which the browser stores it in `localStorage`.

The server generates a new token every time it starts, so you must paste the new token into Settings after each restart. To keep a single token across restarts, set the `APP_API_TOKEN` environment variable before starting the server, for example `APP_API_TOKEN=pick-a-long-secret npm start`. When that variable is set, the server does not print the `APP API TOKEN` block, so paste the value you chose instead.

## Turn on the AI (optional)

**Ollama:**

```bash
ollama pull llama3.2
ollama serve   # skip if Ollama is already running
```

In **Settings**, choose **Ollama (Local)**, keep the default endpoint `http://localhost:11434/v1/chat/completions`, and click **Save Settings**. Once the settings are saved, click **Test Connection**. It sends one real question through the AI with the saved settings, so a success means the whole configuration works end to end.

**OpenRouter:** in **Settings**, choose **OpenRouter**, paste your key, and click **Save Settings**.

::: tip GitHub Models
GitHub Models still appears in Settings, but GitHub retired the service on 2026-07-30, so you should not create a GitHub token for it. See [Configuration](../reference/configuration.md) for the configuration options that each provider supports.
:::

## Sample Data

On the first run, the application populates the SQLite database with sample projects (Project Alpha, Beta, and Gamma), labor categories with bill and cost rates, and staffing assignments. All of this data comes from `seedSampleData()` in `server/db.ts`.

To reset the sample data, delete `data/finimpact.db`, and the app recreates it with fresh sample data on the next start.

## What You Can Do

The application is organized into four tabs, and each tab covers a different part of the workflow:

| Tab | What it does |
|-----|-------------|
| **Dashboard** | Portfolio overview: stat cards, and budget, spend, and monthly burn per project |
| **AI Analyst** | Ask questions in plain English: swap staff, check burn rates, compare margins. Engine results show as cards; the AI's written analysis follows them |
| **Staffing** | Add or remove staffing assignments; view the labor rate card |
| **Settings** | AI provider, model, endpoint, credentials, and the API token |

The AI Analyst tab requires a model that supports tool calling, also known as function calling.

### Example Queries

Once an AI provider is configured, you can try questions such as these in the AI Analyst tab:

- *"What if we swap the Senior Dev for two Mid-level Devs on Project Alpha?"*
- *"Flag projects that will exhaust budget within 3 months"*
- *"Compare original bid against current actuals for Beta"*
- *"Which labor categories are dragging margin down?"*

## Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Runtime | Node.js 22+ | Runs TypeScript directly through `tsx`, no separate compile step for the server |
| Server | Express + TypeScript | Minimal, well-known |
| Database | SQLite (better-sqlite3) | Zero-config, single file, portable |
| AI (local) | Ollama | Default provider; works offline |
| AI (cloud) | OpenRouter | Optional hosted models; API key required |
| Calc Engine | Pure TypeScript | Deterministic, unit-tested |
| Frontend | React 19 + Vite + Tailwind | Fast dev, small bundle |
