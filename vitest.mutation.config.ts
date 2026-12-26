import { configDefaults, defineConfig } from "vitest/config";
import base from "./vitest.config";

// The unit test config, narrowed for `stryker run` (see stryker.config.mjs).
export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ["server/engine/__tests__/**/*.test.ts"],
    // Stryker runs tests in worker threads, where setting process.env.TZ does
    // not change the time zone, so this file fails there. `npm test` runs it.
    exclude: [...configDefaults.exclude, "**/timezone-independence.test.ts"],
  },
});
