# Getting Started

## Prerequisites

You need Node.js. Everything else is optional and only affects the AI features. The app runs without any AI provider. You just can't ask it questions in plain English.

- **Node.js 22 or newer** ([download](https://nodejs.org/)). `package.json` sets `"engines": { "node": ">=22" }`.
- **Optional:** [Ollama](https://ollama.com/), to run a model on your own machine. This is the default provider. On the default `localhost` endpoint nothing is sent to a cloud service. If you point `ollama_endpoint` at a hosted instance, data does leave your machine.
- **Optional:** an [OpenRouter](https://openrouter.ai/) API key, for hosted models. Model ids ending in `:free` cost nothing.

## Installation

### Option A: Double-click (Windows)

1. Double-click `start.bat`.
2. On first run it installs packages and builds the client. This takes a few minutes.
3. Your browser opens to `http://127.0.0.1:3000`.

::: warning Node version message
`start.bat` prints "Requires Node.js 18+" if Node is missing. The real minimum is Node.js 22.
:::

### Option B: Manual (any OS)

```bash
npm run setup   # installs root + client packages, then builds the client
npm start       # serves the app on http://127.0.0.1:3000
```

`npm run setup` is exactly `npm run install:all && npm run build`, so you don't need to run those separately. `npm start` does not open a browser for you. Open `http://127.0.0.1:3000` yourself.

### Option C: Development (live reload)

```bash
npm run install:all
npm run dev
# Server: http://127.0.0.1:3000
# Client dev: http://localhost:5173 (passes /api calls to 127.0.0.1:3000)
```

## First run: paste the API token

Saving settings and asking questions both need the app's API token, sent in the `x-app-token` header. Reading data (the Dashboard and Staffing lists) does not.

1. In the terminal where the server started, find the block labeled `APP API TOKEN`. The token is on the line under it.
2. In the app, open **Settings**, paste it into **API Token**, and click **Save**. The browser stores it in `localStorage`.

The server makes a new token every time it starts, so paste it again after a restart. To keep one token, set `APP_API_TOKEN` before starting, for example `APP_API_TOKEN=pick-a-long-secret npm start`. When that variable is set, the server does not print the `APP API TOKEN` block. Paste the value you chose instead.

## Turn on the AI (optional)

**Ollama:**

```bash
ollama pull llama3.2
ollama serve   # skip if Ollama is already running
```

In **Settings**, choose **Ollama (Local)**, keep the endpoint `http://localhost:11434/v1/chat/completions`, and click **Save**. Then click **Test Connection**. The test sends one real question through the AI using the saved settings.

**OpenRouter:** in **Settings**, choose **OpenRouter**, paste your key, and click **Save**.

::: tip GitHub Models
GitHub Models still appears in Settings, but GitHub retired the service on 2026-07-30. Don't create a GitHub token for it. See [Configuration](../reference/configuration.md) for each provider's options.
:::

## Sample Data

On first run, the app fills the SQLite database with sample data:

| Project | Budget |
|---------|--------|
| Project Alpha | $1,250,000 |
| Project Beta | $2,100,000 |
| Project Gamma | $680,000 |

Plus **8 labor categories** with bill and cost rates, and **8 staffing assignments** across the projects. The source is `seedSampleData()` in `server/db.ts`.

Delete `data/finimpact.db` to reset to the sample data. The app recreates it on the next start.

## What You Can Do

The app has four tabs:

| Tab | What it does |
|-----|-------------|
| **Dashboard** | Portfolio overview: stat cards, and budget, spend, and monthly burn per project |
| **AI Analyst** | Ask questions in plain English: swap staff, check burn rates, compare margins. Engine results show as cards; the AI's written analysis follows them |
| **Staffing** | Add or remove staffing assignments; view the labor rate card |
| **Settings** | AI provider, model, endpoint, credentials, and the API token |

The AI Analyst tab needs a model that supports tool calling (function calling).

### Example Queries

Try these in the AI Analyst tab:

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
