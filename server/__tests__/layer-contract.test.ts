import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");
const ENGINE_DIR = path.join(REPO_ROOT, "server", "engine");
const CLIENT_SRC_DIR = path.join(REPO_ROOT, "client", "src");

const FORBIDDEN_IO_GLOBALS = /\b(?:fetch|XMLHttpRequest)\s*\(/;

function walkFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "__tests__" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results.sort();
}

function rel(file: string): string {
  return path.relative(REPO_ROOT, file).replace(/\\/g, "/");
}

function extractModuleSpecifiers(source: string): Array<{
  clause: string;
  specifier: string;
  isTypeOnly: boolean;
}> {
  const matches: Array<{ clause: string; specifier: string; isTypeOnly: boolean }> = [];
  const staticRe = /^\s*(import|export)\s+([\s\S]*?)\s+from\s+["']([^"']+)["']/gm;
  for (const m of source.matchAll(staticRe)) {
    const kind = m[1];
    const clause = m[2];
    const specifier = m[3];
    if (!kind || !clause || !specifier) continue;
    matches.push({
      clause: `${kind} ${clause.replace(/\s+/g, " ").trim()}`,
      specifier,
      isTypeOnly: /^type\s+/.test(clause.trim()),
    });
  }
  const sideEffectRe = /^\s*import\s+["']([^"']+)["']/gm;
  for (const m of source.matchAll(sideEffectRe)) {
    const specifier = m[1];
    if (!specifier) continue;
    matches.push({ clause: `import "${specifier}"`, specifier, isTypeOnly: false });
  }
  const dynamicRe = /\b(?:import|require)\s*\(\s*["']([^"']+)["']\s*\)/g;
  for (const m of source.matchAll(dynamicRe)) {
    const specifier = m[1];
    if (!specifier) continue;
    matches.push({ clause: m[0], specifier, isTypeOnly: false });
  }
  return matches;
}

// A "./" prefix does not keep an import in the engine ("./../db.js"), so resolve
// it from the importing file and check where it lands.
function isAllowedEngineImport(file: string, specifier: string): boolean {
  if (specifier === "zod") return true;
  if (!specifier.startsWith("./")) return false;
  const target = path.resolve(path.dirname(file), specifier);
  const [firstSegment] = path.relative(ENGINE_DIR, target).split(path.sep);
  return firstSegment !== "..";
}

describe("layer contract", () => {
  it.each([
    ["executor.ts", "zod", true],
    ["executor.ts", "./types.js", true],
    ["nested/rule.ts", "./helpers.js", true],
    ["executor.ts", "./../db.js", false],
    ["executor.ts", "./sub/../../db.js", false],
    ["executor.ts", "./../engine-old/labor.js", false],
    ["nested/rule.ts", "./../../db.js", false],
    ["executor.ts", "../db.js", false],
    ["nested/rule.ts", "../types.js", false],
    ["executor.ts", "node:fs", false],
  ])("judges an engine import: %s -> %s allowed=%s", (file, specifier, allowed) => {
    expect(isAllowedEngineImport(path.join(ENGINE_DIR, file), specifier)).toBe(allowed);
  });

  it("keeps server/engine pure: imports only ./* modules inside the engine and zod", () => {
    const engineFiles = walkFiles(ENGINE_DIR, [".ts"]);
    expect(engineFiles.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of engineFiles) {
      const source = readFileSync(file, "utf8");
      for (const { clause, specifier } of extractModuleSpecifiers(source)) {
        if (!isAllowedEngineImport(file, specifier)) {
          violations.push(`${rel(file)}: forbidden import "${specifier}" (${clause})`);
        }
      }
      if (FORBIDDEN_IO_GLOBALS.test(source)) {
        violations.push(`${rel(file)}: forbidden network I/O call (fetch/XMLHttpRequest)`);
      }
    }

    expect(violations).toEqual([]);
  });

  it("restricts client/src imports from server/engine to import type from types", () => {
    const clientFiles = walkFiles(CLIENT_SRC_DIR, [".ts", ".tsx"]);
    expect(clientFiles.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of clientFiles) {
      const source = readFileSync(file, "utf8");
      for (const { clause, specifier, isTypeOnly } of extractModuleSpecifiers(source)) {
        if (!specifier.includes("server/engine")) continue;
        if (!isTypeOnly) {
          violations.push(`${rel(file)}: non-type import from "${specifier}" (${clause})`);
        }
        if (!/server\/engine\/types(?:\.[cm]?[jt]s)?$/.test(specifier)) {
          violations.push(`${rel(file)}: must import only from server/engine/types, got "${specifier}"`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
