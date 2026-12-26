/**
 * Mutation testing: Stryker plants small bugs in the module below, one at a
 * time, and counts how many the engine's tests catch. mutation.yml runs it
 * monthly.
 */
export default {
  // Works out every before/after figure in a what-if answer.
  mutate: ["server/engine/scenarios.ts"],
  testRunner: "vitest",
  vitest: { configFile: "vitest.mutation.config.ts" },
  thresholds: {
    high: 90,
    low: 75,
    // The run fails below this score. Only raise it, to just under a new score.
    break: 76.9,
  },
  reporters: ["clear-text", "html", "json"],
  clearTextReporter: { logTests: false },
  allowConsoleColors: false,
};
