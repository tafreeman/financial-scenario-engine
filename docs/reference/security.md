# Security

## Data Privacy

- All project data lives in a local SQLite file, `data/finimpact.db` by default or the path set in `DB_PATH`.
- The app collects no analytics and sends no tracking data. The LLM call counters behind `GET /api/telemetry/llm` stay in memory and reset when the server restarts.
- The app needs no cloud service to run. It reaches the network only for a cloud LLM provider or a remote Ollama endpoint, and for the GitHub Models catalog when a GitHub token is available (see [Network Access](#network-access)).

## LLM Privacy

The app uses one LLM provider at a time, and your choice decides whether anything leaves the machine. The two cloud providers send a context snapshot to a third party, whereas Ollama on its default local endpoint does not. Because `ollama_endpoint` is configurable and accepts any public HTTPS host, an Ollama instance pointed at a hosted server counts as a cloud provider (see the Ollama section below).

With any provider, `buildAnonymizedContextSnapshot()` first replaces person names with `Staff-1`, `Staff-2`, and so on. Project names, role names, and financial figures are not redacted, because the model needs them to resolve a query and analyze it.

### GitHub Models (cloud)

This provider is legacy, because GitHub retired the GitHub Models service on 2026-07-30 (see [AI Workflows](../guide/ai-workflows.md#llm-providers)).

- A PAT you enter in Settings is stored only in local SQLite and is not logged. `GET /api/config` returns it masked, showing only the first 4 and last 4 characters.
- The PAT is sent only over HTTPS, to the configured `endpoint` (default `models.github.ai`). The config validator rejects a plain `http` endpoint and any host that resolves to a loopback or private-range address.

### OpenRouter (cloud)

- An API key you enter in Settings is stored only in local SQLite and is not logged. `GET /api/config` masks it the same way as the GitHub PAT.
- The key is sent only over HTTPS, to the configured `openrouter_endpoint` (default `openrouter.ai`), under the same validator rules as the GitHub `endpoint`.
- Check your account's data policy before using a free model, because OpenRouter's privacy settings treat paid and free models differently. Verify your training and logging opt-outs before relying on a `:free` model beyond development, since person names are redacted but real project names, rate cards, and financial figures are sent. See [OpenRouter's privacy & logging docs](https://openrouter.ai/docs/features/privacy-and-logging).

### Ollama (local by default)

On the seeded default endpoint, `http://localhost:11434/v1/chat/completions`, all inference happens on your own machine, needs no PAT or API key, and sends no AI request off the device.

This holds only while the endpoint is local. `ollama_endpoint` is writable through Settings and `PUT /api/config`, and the validator (`server/ssrf.ts`) accepts any public HTTPS host, allows plain `http` for loopback only, and rejects private-range addresses. Point it at a hosted Ollama and the same context snapshot goes to that third party, with the same handling questions as any cloud provider. Check the endpoint before treating a run as offline.

### What gets sent to the LLM

The table below applies to both cloud providers (GitHub Models and OpenRouter) and to an Ollama instance configured against a remote endpoint, whereas under a local Ollama none of this leaves your machine.

| Data | Sent? | Notes |
|------|-------|-------|
| Person names from the database | No | Replaced with `Staff-1`, `Staff-2`, etc. A name you type in a question is sent as typed |
| Project names | Yes | Needed for project resolution |
| Role/category names | Yes | Needed for staffing analysis |
| Financial figures | Yes | Context for reading the question; the engine does the calculations |
| Your PAT / API key | Yes | Auth header to the selected provider. A GitHub token also goes to the GitHub Models catalog whenever Settings loads the model list, whichever provider is selected |

## Network Access

| Destination | When | Purpose |
|-------------|------|---------|
| `models.github.ai`, or the configured `endpoint` | GitHub provider selected | LLM inference |
| `models.github.ai/catalog/models` | Settings loads the model list (`GET /api/models`) while a GitHub token is available | Model catalog |
| `openrouter.ai`, or the configured `openrouter_endpoint` | OpenRouter provider selected | LLM inference |
| `localhost:11434` | Ollama provider selected, default endpoint | Local LLM inference |
| whatever `ollama_endpoint` names | Ollama provider pointed at a remote host | Remote LLM inference, no longer offline |
| None | App itself | Server binds to `127.0.0.1` by default |

## CORS Configuration

The server defaults to allowing requests only from the Vite dev-client origins `http://localhost:5173` and `http://127.0.0.1:5173`, so a deployment behind a reverse proxy or on a hosted environment needs the `CORS_ORIGIN` environment variable set to the application's actual origin:

```bash
CORS_ORIGIN=https://your-app.example.com npm start
```

Leaving `CORS_ORIGIN` unset in production causes browsers to reject cross-origin requests from the production domain. That explicit origin requirement is what stops arbitrary pages in a user's browser from reading API data, including `/api/config`.

## Reverse-Proxy Mode: `TRUST_PROXY_HOPS`

Behind a reverse proxy, the socket-level source of every request is the proxy's own address, not the client's. Unless you tell Express to trust that proxy, `req.ip` resolves to the proxy address on every request. Every per-IP rate limiter in `server/routes.ts`, including the 300/min ceiling on read routes and the 10/min ceiling on scenario routes, then shares a single bucket across every client behind the proxy, and one abusive client can exhaust the budget for everyone else.

Set `TRUST_PROXY_HOPS` to the number of reverse proxies actually in front of this process (typically `1`):

```bash
TRUST_PROXY_HOPS=1 CORS_ORIGIN=https://your-app.example.com npm start
```

`TRUST_PROXY_HOPS` defaults to `0`, which means no proxy is trusted and Express reads the real socket address, and that default matches this app's out-of-the-box direct-bind deployment.

Never set it to a value meaning "trust everything." Express's `trust proxy: true` trusts the whole `X-Forwarded-For` chain, and the left-most entry in that header is client-spoofable, so any caller can send `X-Forwarded-For: 1.2.3.4` and walk past the per-IP ceiling. A specific hop count makes Express read the Nth entry from the right, which is the one your own trusted proxy appended. See `server/trust-proxy.ts` for the full rationale.

## Recommendations for Sensitive Environments

1. Use Ollama on its default local endpoint and make sure no GitHub token is available, so no request leaves the machine. The app looks for a token in Settings, then `GITHUB_TOKEN`, then `gh auth token`, and `FSE_DISABLE_GH_TOKEN=1` turns off the `gh` lookup.
2. Verify data classification before using either cloud provider (GitHub Models or OpenRouter) in a regulated environment. For OpenRouter, also confirm your account's training and logging opt-outs (see the OpenRouter section above).
3. Back up `data/finimpact.db`, because it holds all project data.
4. Do not expose the server to external networks. It binds to `127.0.0.1` by default.

::: danger Do Not Modify
`buildAnonymizedContextSnapshot()` in `server/db.ts` is privacy-critical. Do not modify it in a way that could leak real person names to external APIs.
:::
