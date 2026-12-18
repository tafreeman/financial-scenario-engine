import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { agenticScenario, parseIntent } from "../ai.js";
import { getConfig, setConfig } from "../db.js";

const configKeys = ["llm_provider", "ollama_endpoint", "ollama_model", "temperature", "max_tokens"] as const;
let original: Record<(typeof configKeys)[number], string>;

beforeEach(() => {
  original = Object.fromEntries(configKeys.map((k) => [k, getConfig(k)])) as typeof original;
  setConfig("llm_provider", "ollama");
  setConfig("ollama_endpoint", "http://localhost:11434/v1/chat/completions");
  setConfig("ollama_model", "llama3.2");
  setConfig("temperature", "0.7");
  setConfig("max_tokens", "1234");
});

afterEach(() => {
  for (const k of configKeys) setConfig(k, original[k]);
  vi.unstubAllGlobals();
});

type Body = { temperature?: number; max_tokens?: number; tools?: unknown };

function bodies(fetchMock: ReturnType<typeof vi.fn>): Body[] {
  return fetchMock.mock.calls.map((c) => JSON.parse((c[1] as { body: string }).body) as Body);
}

describe("Settings temperature / max_tokens reach the agent loop", () => {
  it("agent step carries the configured values", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ finish_reason: "stop", message: { role: "assistant", content: "done" } }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await agenticScenario("what if we add a person?");

    const sent = bodies(fetchMock);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.temperature).toBe(0.7);
    expect(sent[0]?.max_tokens).toBe(1234);
  });

  it("final-summary request after the iteration cap carries them too", async () => {
    const toolTurn = {
      ok: true,
      json: async () => ({
        choices: [{
          finish_reason: "tool_calls",
          message: {
            role: "assistant",
            content: null,
            tool_calls: [{
              id: "call_1", type: "function",
              function: { name: "run_scenario", arguments: "{}" },
            }],
          },
        }],
      }),
    };
    const summary = {
      ok: true,
      json: async () => ({
        choices: [{ finish_reason: "stop", message: { role: "assistant", content: "summary" } }],
      }),
    };
    const fetchMock = vi.fn();
    for (let i = 0; i < 8; i++) fetchMock.mockResolvedValueOnce(toolTurn);
    fetchMock.mockResolvedValueOnce(summary);
    vi.stubGlobal("fetch", fetchMock);

    const result = await agenticScenario("explore");

    const sent = bodies(fetchMock);
    expect(sent).toHaveLength(9);
    expect(result.content).toBe("summary");
    for (const b of sent) {
      expect(b.temperature).toBe(0.7);
      expect(b.max_tokens).toBe(1234);
    }
    expect(sent[8]?.tools).toBeUndefined();
  });

  it("parseIntent stays at temperature 0 / max_tokens 1500 regardless of Settings", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ finish_reason: "stop", message: { role: "assistant", content: "not json" } }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await parseIntent("anything", "ctx");

    const sent = bodies(fetchMock);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent[0]?.temperature).toBe(0);
    expect(sent[0]?.max_tokens).toBe(1500);
  });
});
