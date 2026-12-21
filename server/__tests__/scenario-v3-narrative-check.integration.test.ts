/**
 * /api/scenario/v3 attaches a narrative_check listing "$" and "%" figures in
 * the model's prose that no explored scenario contains
 * (server/narration-figures.ts). The agent loop is mocked so the test needs
 * no provider; the real router and route handler run over real HTTP.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import express from "express";
import http from "http";
import type { AgenticResponse } from "../ai.js";

const agenticScenario = vi.fn<(query: string) => Promise<AgenticResponse>>();

vi.mock("../ai.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../ai.js")>();
  return { ...actual, agenticScenario: (query: string) => agenticScenario(query) };
});

const { apiRouter } = await import("../routes.js");
const { APP_SECRET } = await import("../auth.js");

let server: http.Server;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api", apiRouter);
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

function postV3(query: string): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const bodyStr = JSON.stringify({ query });
    const addr = server.address() as { port: number };
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: addr.port,
        path: "/api/scenario/v3",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(bodyStr),
          "x-app-token": APP_SECRET,
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => { data += chunk; });
        res.on("end", () => {
          resolve({ statusCode: res.statusCode ?? 0, body: JSON.parse(data) as Record<string, unknown> });
        });
      },
    );
    req.on("error", reject);
    req.write(bodyStr);
    req.end();
  });
}

const explored = [{ delta: { monthly_burn: -12_000 } }] as unknown as AgenticResponse["scenarios_explored"];

describe("POST /api/scenario/v3 narrative_check", () => {
  it("lists a figure the model wrote that no explored scenario holds", async () => {
    agenticScenario.mockResolvedValueOnce({
      content: "Swapping saves $12,000 a month and $999,999 over the project.",
      model: "mock",
      tokensUsed: 10,
      scenarios_explored: explored,
    });
    const res = await postV3("what if we swap the lead?");
    expect(res.statusCode).toBe(200);
    expect(res.body.narrative_check).toEqual({ checked: 2, unsupported: ["$999,999"] });
    expect(res.body.content).toBe("Swapping saves $12,000 a month and $999,999 (unverified) over the project.");
  });

  it("omits the check when the loop reports an error", async () => {
    agenticScenario.mockResolvedValueOnce({
      content: "AI provider not configured.",
      model: "mock",
      tokensUsed: 0,
      scenarios_explored: [],
      error: "provider_unconfigured",
    });
    const res = await postV3("what if we swap the lead?");
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toHaveProperty("narrative_check");
  });
});
