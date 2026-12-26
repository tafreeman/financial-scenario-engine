/** Tests for scripts/find-weakened-checks.ts, the pull request check on checks. */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { findReason, findWeakenings } from "../../scripts/find-weakened-checks.js";

const SCRIPT = resolve(import.meta.dirname, "../../scripts/find-weakened-checks.ts");

/** The findings when one file goes from `before` to `after`. */
function changed(path: string, before: string, after: string): string[] {
  return findWeakenings({ [path]: before }, { [path]: after });
}

describe("coverage thresholds", () => {
  const vitest = (thresholds: string) =>
    `export default defineConfig({ test: { coverage: { include: ["server/**/*.ts"], thresholds: { ${thresholds} } } } });`;
  const engine = (lines: number) => `lines: 80, "server/engine/**": { lines: ${lines} }`;

  it.each([
    ["lowered", vitest("lines: 91"), vitest("lines: 90.9"), true],
    ["lowered for one folder", vitest(engine(91)), vitest(engine(90)), true],
    ["commented out", vitest("lines: 91"), vitest("/* lines: 91 */"), true],
    ["replaced by a computed value", vitest("lines: 91"), vitest("lines: floor"), true],
    ["raised", vitest("lines: 91"), vitest("lines: 92"), false],
    ["added for one folder", vitest("lines: 80"), vitest(engine(91)), false],
  ])("%s", (_, before, after, flagged) => {
    const findings = changed("vitest.config.ts", before, after);
    expect(findings.length > 0).toBe(flagged);
    for (const finding of findings) expect(finding).toContain("Floor");
  });
});

describe("tool settings", () => {
  const rules = (body: string) => `export default [{ rules: { ...js.configs.recommended.rules, ${body} } }];`;

  it.each([
    ["eslint.config.js", rules('"no-eval": "error"'), rules('"no-eval": "warn"'), true],
    ["eslint.config.js", rules(""), rules('"no-undef": "off"'), true],
    ["eslint.config.js", rules('"no-eval": "error"'), 'export default [{ rules: { "no-eval": "error" } }];', true],
    ["eslint.config.js", 'export default [{ ignores: ["dist/**"] }];', 'export default [{ ignores: ["dist/**", "server/**"] }];', true],
    ["eslint.config.js", rules('"no-eval": "warn"'), rules('"no-eval": "error"'), false],
    ["tsconfig.json", '{ "compilerOptions": { "strict": true } }', '{ "compilerOptions": { "strict": false } }', true],
    ["client/tsconfig.json", '{ "compilerOptions": { "strict": true } }', '{ "compilerOptions": {} }', true],
    ["tsconfig.json", '{ "compilerOptions": {} }', '{ "compilerOptions": { "strictNullChecks": false } }', true],
    ["tsconfig.json", '{ "compilerOptions": {} }', '{ "compilerOptions": { "noUnusedLocals": true } }', false],
    ["tsconfig.json", '{ "compilerOptions": {} }', '{ "compilerOptions": { "noCheck": true } }', true],
    ["tsconfig.json", '{ "compilerOptions": { "noCheck": true } }', '{ "compilerOptions": { "noCheck": false } }', false],
    ["vitest.config.ts", 'x({ coverage: { exclude: ["a.ts"] } })', 'x({ coverage: { exclude: ["a.ts", "b.ts"] } })', true],
    ["package.json", '{ "scripts": { "lint": "eslint ." } }', '{ "scripts": { "lint": "eslint server" } }', true],
    ["package.json", '{ "dependencies": { "zod": "^4.0.0" } }', '{ "dependencies": { "zod": "^4.1.0", "ignore": "^7.0.0" } }', false],
    [".gitleaksignore", "# note\nabc:a.ts:key:1\n", "# note\nabc:a.ts:key:1\ndef:b.ts:key:2\n", true],
    [".gitleaksignore", "abc:a.ts:key:1\n", "# note\n", false],
  ])("%s: %s -> %s is flagged: %s", (path, before, after, flagged) => {
    expect(changed(path, before, after)).toHaveLength(flagged ? 1 : 0);
  });
});

describe("skips and exemptions in source files", () => {
  it.each([
    'it.skip("a", () => {});',
    'test.only("a", () => {});',
    'describe.todo("a");',
    'test.describe.skip("a", () => {});',
    'test.fixme(true, "later");',
    "it.skipIf(process.env.CI)('a', () => {});",
    'it("a", { skip: true }, () => {});',
    "const x = 1; // eslint-disable-line no-magic-numbers",
    "/* eslint-disable */",
    "/* eslint no-eval: 0 */",
    "// @ts-expect-error later",
    "{/* @ts-ignore */}",
    "// @ts-nocheck",
    "/* v8 ignore next 3 */",
    `const quote = s.replace(/'/g, ""); // eslint-disable-line`,
    'const key = "abc"; // gitleaks:allow',
  ])("flags a new %s", line => {
    const [finding, ...rest] = changed("server/a.ts", "const y = 1;\n", `const y = 1;\n${line}\n`);
    expect(finding).toContain("server/a.ts:2");
    expect(rest).toEqual([]);
  });

  it.each([
    'const text = "it.skip(1) // eslint-disable";',
    "// This used to be it.skip, and eslint-disable hid it.",
    "const matched = /x/.test(value);",
  ])("does not flag %s", line => {
    expect(changed("server/a.ts", "", line)).toEqual([]);
  });

  it("does not flag a marker that moves or is removed, or an edit beside one", () => {
    const line = "f(1); // eslint-disable-line no-eval";
    expect(findWeakenings({ "a.ts": line }, { "b.ts": line })).toEqual([]);
    expect(changed("a.ts", line, "f(1);")).toEqual([]);
    expect(changed("a.ts", line, "f(2); // eslint-disable-line no-eval")).toEqual([]);
    expect(changed("a.ts", line, "f(1); // eslint-disable-line")).toHaveLength(1);
  });

  it("flags moving a skip from one test to another", () => {
    expect(changed("a.test.ts", 'it.skip("a");\nit("b");', 'it("a");\nit.skip("b");')).toHaveLength(1);
  });
});

describe("workflows and other check configuration", () => {
  const path = ".github/workflows/ci.yml";
  const workflow = "steps:\n  - uses: actions/checkout@aaa  # v7\n  - run: npm test\n";

  it("flags an edit, a new file and a deleted file, but not an action version bump", () => {
    expect(changed(path, workflow, `${workflow}    continue-on-error: true\n`)).toHaveLength(1);
    expect(findWeakenings({}, { [path]: workflow })).toHaveLength(1);
    expect(findWeakenings({ [path]: workflow }, {})).toHaveLength(1);
    expect(changed(path, workflow, workflow.replace("aaa  # v7", "bbb  # v8"))).toEqual([]);
  });

  it("flags an edit to this check or to the accepted-findings baseline", () => {
    expect(changed("scripts/find-weakened-checks.ts", "a", "b")).toHaveLength(1);
    expect(changed(".archify/analysis-baseline.json", "{}", "[]")).toHaveLength(1);
  });
});

describe("the reason in the description", () => {
  it.each([
    ["Summary\n\nWeakened check: the floor was wrong\n", "the floor was wrong"],
    ["weakened check:   ok because x\r\n", "ok because x"],
    ["Weakened check:\nnext line", null],
    ["Weakened check: <reason>", null],
    // GitHub hides everything after a comment that is never closed.
    ["<!-- open\nWeakened check: hidden", null],
    ["<!-- a --> x\nWeakened check: shown <!-- b -->", "shown"],
    ["<!-- Weakened check: hidden -->", null],
    ["", null],
  ])("reads %j as %j", (body, reason) => {
    expect(findReason(body)).toBe(reason);
  });
});

describe("the command", () => {
  it("compares two commits and writes the report and the step outputs", () => {
    const repo = mkdtempSync(join(tmpdir(), "weakened-checks-"));
    try {
      const git = (...args: string[]) =>
        execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd: repo });
      git("init", "-q");
      for (const lines of [90, 80]) {
        writeFileSync(join(repo, "vitest.config.ts"), `x({ thresholds: { lines: ${lines} } });\n`);
        git("add", ".");
        git("commit", "-qm", String(lines));
      }

      execFileSync(process.execPath, [SCRIPT, "HEAD^1", "HEAD", "report.md", "output"], {
        cwd: repo,
        env: { ...process.env, PR_BODY: "no reason here" },
        stdio: "pipe",
      });

      const report = readFileSync(join(repo, "report.md"), "utf8");
      expect(report).toContain("from 90 to 80");
      expect(report).toContain("Weakened check:");
      expect(readFileSync(join(repo, "output"), "utf8")).toBe("weakened=true\nreason=false\n");
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
