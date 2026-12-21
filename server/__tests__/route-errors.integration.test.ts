/**
 * The LLM-backed scenario routes answer a server failure with a generic 500
 * (the thrown message stays in the server log), and /scenario/v3 clears its
 * timeout timer once the agent loop settles. The LLM calls are mocked; the
 * real router runs over real HTTP against the in-memory test DB.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from "vitest";
import express from "express";
import type { Server } from "http";
import type { AgenticResponse } from "../ai.js";

const agenticScenario = vi.fn<(query: string) => Promise<AgenticResponse>>();
const parseIntent = vi.fn<() => Promise<never>>();

vi.mock("../ai.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../ai.js")>();
  return {
    ...actual,
    agenticScenario: (query: string) => agenticScenario(query),
    parseIntent: () => parseIntent(),
  };
});

const { apiRouter } = await import("../routes.js");
const { APP_SECRET } = await import("../auth.js");

/** Mirrors MAX_AGENTIC_TIMEOUT_MS in server/routes.ts. */
const AGENTIC_TIMEOUT_MS = 90_000;
const SECRET_DETAIL = "SQLITE_ERROR: no such table: /srv/private/finimpact.db";

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api", apiRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
  baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

function post(path: string): Promise<Response> {
  return fetch(`${baseUrl}/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-app-token": APP_SECRET },
    body: JSON.stringify({ query: "what if we swap the lead?" }),
  });
}

describe("scenario routes on an unexpected failure", () => {
  it.each(["/scenario/v2", "/scenario/v2/parse-only", "/scenario/v3"])(
    "%s returns a generic 500 and logs the cause",
    async (path) => {
      const failure = new Error(SECRET_DETAIL);
      parseIntent.mockRejectedValueOnce(failure);
      agenticScenario.mockRejectedValueOnce(failure);

      const res = await post(path);

      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: "Internal server error" });
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining(path), failure);
    },
  );
});

describe("POST /api/scenario/v3 timeout timer", () => {
  it.each([
    ["succeeds", () => agenticScenario.mockResolvedValueOnce({
      content: "", model: "mock", tokensUsed: 0, scenarios_explored: [],
    })],
    ["fails", () => agenticScenario.mockRejectedValueOnce(new Error("boom"))],
  ])("is cleared when the agent loop %s", async (_outcome, arrange) => {
    arrange();
    const setSpy = vi.spyOn(globalThis, "setTimeout");
    const clearSpy = vi.spyOn(globalThis, "clearTimeout");

    await post("/scenario/v3");

    const index = setSpy.mock.calls.findIndex(([, ms]) => ms === AGENTIC_TIMEOUT_MS);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(clearSpy).toHaveBeenCalledWith(setSpy.mock.results[index]?.value);
  });
});
