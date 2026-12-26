/**
 * Lists the ways a pull request weakens this repository's own checks.
 *
 * Compares two git revisions and reports lowered floors, loosened tool
 * settings, new test skips, new inline exemptions, and edits to workflows or
 * other check configuration. .github/workflows/weakened-checks.yml runs it on
 * every pull request.
 *
 * It imports only Node built-ins and uses only types that Node can strip, so
 * `node scripts/find-weakened-checks.ts` runs before any `npm ci`.
 */

import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Text of the changed files, by path. */
type Files = Record<string, string>;
/** A setting's dotted path and one of its values. */
type Setting = readonly [path: string, value: string];

const WORKFLOWS = /^\.github\/(workflows|actions)\//;
const TOOL_CONFIG =
  /^((vitest(\.\w+)?|playwright|eslint|stryker)\.config\.\w+|(client\/)?(package|tsconfig(\.\w+)?)\.json|server\/evals\/eval-config\.ts)$/;
/** Any edit to these is reported, because none has a setting that can be read as looser or stricter. */
const CHECK_CONFIG = new Set([
  ".archify/analysis-baseline.json",
  ".archify/analysis.config.json",
  ".husky/pre-commit",
  "scripts/find-weakened-checks.ts",
]);
const SOURCE = /\.[cm]?[jt]sx?$/;

/** A comment, a string, a word (also `...spread.name` and numbers), or punctuation. */
const TOKEN = /\/\/.*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|[-\w$.]+|[{}[\]:=]/g;
/** compilerOptions that only ever add errors, and the ones that hide them. */
const STRICT_OPTION = /^(strict|no(?!Check$)[A-Z]|exact|useUnknown|alwaysStrict|forceConsistent|verbatim|isolated)/;
const LAX_OPTION = /^(skip|allowUn|allowJs|suppress|noCheck$)/;
const WEAK_LEVELS = new Set(["off", "warn", "0", "1"]);

/** A finished string literal on one line, so that text inside it is not read as code. */
const STRING = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g;
const SKIP =
  /\b(it|test|describe|suite|context|ctx|testInfo)(\.\w+)*\.(skip|skipIf|runIf|only|todo|fixme|fails?)\b|\b(skip|only|todo|fails):\s*true\b/;
const EXEMPTION =
  /(\/\/+|\/\*+)\s*(eslint-disable|@ts-(ignore|expect-error|nocheck)|(v8|c8|istanbul) ignore|Stryker disable).*|\/\*+\s*eslint\s+[\w@/-]+\s*:.*|(\/\/|\/\*).*gitleaks:allow.*/;

const ACTION_VERSION = /(uses:\s*[^@\s]+)@\S+(\s*#.*)?/g;
const REASON = /^[ \t]*weakened check:[ \t]*(\S.*?)[ \t]*\r?$/im;
const PLACEHOLDER = "<reason>";

/** Describe each weakened check, given the changed files' old and new text. */
export function findWeakenings(before: Files, after: Files): string[] {
  const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  return [
    ...paths.flatMap(path => configFindings(path, before[path], after[path])),
    ...markerFindings(before, after),
  ];
}

/** The text after "Weakened check:" in a pull request description, if there is any. */
export function findReason(body: string): string | null {
  const [start, ...afterOpen] = body.split("<!--");
  // What follows a comment's end is visible. A comment without an end hides the rest.
  const visible = start + afterOpen.map(part => part.split("-->").slice(1).join("-->")).join("");
  const reason = REASON.exec(visible)?.[1];
  return reason === undefined || reason === PLACEHOLDER ? null : reason;
}

function configFindings(path: string, old: string | undefined, now: string | undefined): string[] {
  const change = old === undefined ? "added" : now === undefined ? "deleted" : "edited";
  if (WORKFLOWS.test(path)) {
    // A pinned action moving to a new version is routine and has its own review.
    const same = old?.replace(ACTION_VERSION, "$1") === now?.replace(ACTION_VERSION, "$1");
    return same ? [] : [`Workflow ${change}: \`${path}\``];
  }
  if (CHECK_CONFIG.has(path)) return [`Check configuration ${change}: \`${path}\``];
  if (path === ".gitleaksignore") {
    const entries = (text = "") => text.split(/\r?\n/).filter(line => line.trim() && !line.startsWith("#"));
    return extra(entries(now), entries(old), String).map(line => `Exemption added in ${path}: \`${line}\``);
  }
  return TOOL_CONFIG.test(path) ? settingFindings(path, settings(old ?? ""), settings(now ?? "")) : [];
}

/**
 * Flatten a JSON, JS or TS config to its settings. List items share their
 * list's path. This reads literals only, so a value computed elsewhere is seen
 * by name and not by content.
 */
function settings(text: string): Setting[] {
  const tokens = (text.match(TOKEN) ?? []).filter(token => !/^\/[/*]/.test(token));
  const found: Setting[] = [];
  const parents: string[] = [];
  let key = "";
  for (const [i, token] of tokens.entries()) {
    const text = token.replace(/^(["'])(.*)\1$/, "$2");
    if (/^[:=]$/.test(tokens[i + 1] ?? "")) key = text;
    else if (token === "{") {
      parents.push(key);
      key = "";
    } else if (token === "}") key = parents.pop() ?? "";
    else if (!/^[[\]:=]$/.test(token)) found.push([[...parents, key].filter(Boolean).join("."), text]);
  }
  return found;
}

function settingFindings(file: string, old: Setting[], now: Setting[]): string[] {
  const findings: string[] = [];
  const current = new Map(now);
  for (const [path, value] of old.filter(isFloor)) {
    const next = current.get(path);
    if (next === undefined) findings.push(`Floor removed in ${file}: \`${path}\` was ${value}`);
    else if (!(toNumber(next) >= toNumber(value))) {
      findings.push(`Floor lowered in ${file}: \`${path}\` goes from ${value} to ${next}`);
    }
  }
  const identity = (setting: Setting) => setting.join("\0");
  const removed = extra(old, now, identity).filter(([path, value]) => isCheck(path, value));
  for (const [path, value] of removed) findings.push(`Check removed in ${file}: \`${path}\` loses \`${value}\``);
  // "error" becoming "warn" is one change, already reported as the loss of "error".
  const reported = new Set(removed.map(([path]) => path));
  for (const [path, value] of extra(now, old, identity)) {
    if (isExemption(path, value) && !reported.has(path)) {
      findings.push(`Exemption added in ${file}: \`${path}\` gains \`${value}\``);
    }
  }
  return findings;
}

function isFloor([path, value]: Setting): boolean {
  return /threshold/i.test(path) && !Number.isNaN(toNumber(value));
}

function toNumber(value: string): number {
  return Number(value.replaceAll("_", ""));
}

/** A setting that makes a check stricter or gives it more to look at. */
function isCheck(path: string, value: string): boolean {
  const key = path.split(".").at(-1) ?? "";
  if (/(^|\.)rules(\.|$)/.test(path)) return !WEAK_LEVELS.has(value);
  if (path.startsWith("compilerOptions.") && value === "true") return STRICT_OPTION.test(key);
  if (/threshold/i.test(path)) return value === "true";
  return /^(include|files|extends|mutate)$/.test(key) || /^scripts\.(lint|typecheck|test)/.test(path);
}

/** A setting that makes a check looser or gives it less to look at. */
function isExemption(path: string, value: string): boolean {
  const key = path.split(".").at(-1) ?? "";
  if (/^(dev|peer|optional)?dependencies\./i.test(path)) return false; // a package may be called "ignore"
  if (/(^|\.)rules(\.|$)/.test(path) && WEAK_LEVELS.has(value)) return true;
  if (path.startsWith("compilerOptions.")) {
    return (STRICT_OPTION.test(key) && value === "false") || (LAX_OPTION.test(key) && value === "true");
  }
  return /ignore|exclude|grepInvert|passWithNoTests|allowOnly/i.test(key) && value !== "false";
}

function markerFindings(before: Files, after: Files): string[] {
  // The whole line identifies a skip, so skipping a different test counts. The
  // comment alone identifies an exemption, so editing the code beside it does not.
  const old = Object.entries(before).flatMap(([path, text]) => markers(path, text));
  const now = Object.entries(after).flatMap(([path, text]) => markers(path, text));
  return extra(now, old, marker => `${marker.kind}\0${marker.identity}`).map(
    ({ kind, where, line }) => `${kind} added: \`${where}\` \`${line.replaceAll("`", "'")}\``
  );
}

interface Marker {
  kind: "Test skip" | "Exemption";
  identity: string;
  where: string;
  line: string;
}

function markers(path: string, text: string): Marker[] {
  if (!SOURCE.test(path)) return [];
  return text.split(/\r?\n/).flatMap((raw, i) => {
    const line = raw.trim();
    const code = line.replace(STRING, '""');
    const place = { where: `${path}:${i + 1}`, line };
    const found: Marker[] = [];
    const comment = EXEMPTION.exec(code)?.[0];
    if (comment !== undefined) found.push({ kind: "Exemption", identity: comment, ...place });
    // Only code before a comment can skip a test.
    if (SKIP.test(code.replace(/(\/\/|\/\*|^\*).*/, ""))) found.push({ kind: "Test skip", identity: line, ...place });
    return found;
  });
}

/** The items of `items` left over after pairing each with an equal one in `others`. */
function extra<T>(items: T[], others: T[], identity: (item: T) => string): T[] {
  const counts = new Map<string, number>();
  for (const other of others) counts.set(identity(other), (counts.get(identity(other)) ?? 0) + 1);
  return items.filter(item => {
    const left = counts.get(identity(item)) ?? 0;
    counts.set(identity(item), left - 1);
    return left <= 0;
  });
}

function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function changedFiles(base: string, head: string): [before: Files, after: Files] {
  const before: Files = {};
  const after: Files = {};
  const fields = git("diff", "--name-status", "--no-renames", "-z", base, head).split("\0");
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const [status, path] = [fields[i], fields[i + 1]!];
    const relevant =
      SOURCE.test(path) || TOOL_CONFIG.test(path) || WORKFLOWS.test(path) ||
      CHECK_CONFIG.has(path) || path === ".gitleaksignore";
    if (!relevant) continue;
    if (status !== "A") before[path] = git("show", `${base}:${path}`);
    if (status !== "D") after[path] = git("show", `${head}:${path}`);
  }
  return [before, after];
}

function report(findings: string[], reason: string | null): string {
  if (findings.length === 0) return "This pull request no longer weakens a check.\n";
  const ask = reason
    ? `Reason given: ${reason}`
    : "Please say why: add a line to the pull request description that starts with " +
      `\`Weakened check:\`, for example \`Weakened check: ${PLACEHOLDER}\`.`;
  const items = findings.map(finding => `- ${finding}`).join("\n");
  return `This pull request may weaken a check:\n\n${items}\n\n${ask}\n`;
}

/** Compare two revisions; write a Markdown report and GitHub step outputs. */
function main([base, head, reportPath, outputPath]: string[]): void {
  if (!base || !head || !reportPath || !outputPath) {
    throw new Error("Usage: node find-weakened-checks.ts <base> <head> <report file> <output file>");
  }
  const findings = findWeakenings(...changedFiles(base, head));
  const reason = findReason(process.env.PR_BODY ?? "");
  writeFileSync(reportPath, report(findings, reason));
  appendFileSync(outputPath, `weakened=${findings.length > 0}\nreason=${reason !== null}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
