import {
  type ScenarioOperation,
  type ScenarioResult,
  type ScenarioImpact,
  type PortfolioSnapshot,
  type ProjectSnapshot,
  type LaborCategory,
  type StaffingRecord,
} from "./types.js";
import { calcProjectLabor } from "./labor.js";
import { calcProjectMarginFromLabor } from "./margin.js";
import { fuzzyMatchWithConfidence, ROLE_ABBREVIATIONS } from "./matching.js";
import { calcBudgetMetrics } from "./budget.js";
import { calcEvm, calcPlannedValue, calcEarnedValue } from "./evm.js";
import { calcUtilization } from "./utilization.js";
import {
  applySwap,
  applyAdd,
  applyRemove,
  applyRateChange,
  applyHoursChange,
  calcScenarioImpact,
  calcTimelineExtensionImpact,
  calcUnexpectedCostImpact,
} from "./scenarios.js";
import { calcPortfolioMetrics } from "./portfolio.js";

// ─── Name Resolution ─────────────────────────────────────────────────────────

/**
 * The lower-case words of a name, split on spaces and separators such as "-"
 * and "/". Other symbols stay in the word, so "C#" is not "C++" and "Phase 1"
 * is not "Phase 1.2".
 */
function wordsIn(name: string): string[] {
  return name.toLowerCase().split(/[\s\p{Pd}_/,:;()"]+/u).filter(Boolean);
}

/**
 * The project a name refers to, or null when the portfolio doesn't have it.
 * An exact name wins. Otherwise every word of the name must be a whole word of
 * exactly one project's name ("Alpha" is "Project Alpha"). Sharing only some
 * words is not a match: "Project Omega" is not "Project Zeta".
 * For a short name, the portfolio's own projects come before the ones
 * withDefaultProjects added (negative ids), so adding "Alpha Migration" can't
 * take "Alpha" away from "Project Alpha".
 */
export function resolveProject(
  name: string,
  portfolio: PortfolioSnapshot
): ProjectSnapshot | null {
  const target = name.toLowerCase().trim();
  if (target === "all") return null; // signals portfolio-level operation
  const exact = portfolio.projects.find(p => p.name.toLowerCase().trim() === target);
  if (exact) return exact;
  const words = wordsIn(target);
  if (words.length === 0) return null;
  const candidates = portfolio.projects.filter(p => {
    const projectWords = new Set(wordsIn(p.name));
    return words.every(word => projectWords.has(word));
  });
  const own = candidates.filter(p => p.id > 0);
  const pool = own.length > 0 ? own : candidates;
  return pool.length === 1 ? (pool[0] ?? null) : null;
}

/** Fuzzy match a role name against labor categories, with confidence info */
export function resolveRole(
  name: string,
  categories: LaborCategory[],
  warnings?: string[]
): LaborCategory | null {
  const result = fuzzyMatchWithConfidence(name, categories, c => c.name, ROLE_ABBREVIATIONS);
  if (result.item && result.confidence < 0.7 && warnings) {
    warnings.push(`Low confidence match: "${name}" resolved to "${result.item.name}" (${result.quality} match, ${Math.round(result.confidence * 100)}% confidence).`);
  }
  return result.item;
}

// ─── Default Project ─────────────────────────────────────────────────────────

/** Name of the new project the engine models when an operation names none. */
export const DEFAULT_PROJECT_NAME = "New project";

/** Actions that run against one project rather than the whole portfolio. */
function needsProject(action: ScenarioOperation["action"]): boolean {
  return (
    action !== "burn_rate_check" &&
    action !== "margin_analysis" &&
    action !== "reallocation" &&
    action !== "what_if_composite"
  );
}

/**
 * A project that is not in the portfolio yet, with the values a new project
 * gets: budget and spend 0 and status "active" (the projects table in
 * server/db.ts and POST /api/projects in server/routes.ts), and no staff.
 * That route leaves the dates blank. Here both are the as-of date, because the
 * timeline and EVM math can't run on a blank date. Nothing is saved: the
 * engine does no database I/O.
 */
export function defaultProject(name: string, id: number, asOfDate: Date): ProjectSnapshot {
  const day = asOfDate.toISOString().slice(0, 10);
  return {
    id, name, total_budget: 0, spent_to_date: 0,
    start_date: day, end_date: day, status: "active", staffing: [],
  };
}

/**
 * The default project, looked up by exact name. The short-name rule in
 * resolveProject would also take "New project" for "New Project Apollo".
 */
function findDefaultProject(portfolio: PortfolioSnapshot): ProjectSnapshot | null {
  const target = DEFAULT_PROJECT_NAME.toLowerCase();
  return portfolio.projects.find(p => p.name.toLowerCase() === target) ?? null;
}

/** The project an operation names, or undefined for none or "all". */
function namedProject(operation: ScenarioOperation): string | undefined {
  const name = operation.project;
  return name && name.toLowerCase().trim() !== "all" ? name : undefined;
}

/** Every project an operation and its sub-operations will look up. */
function projectNamesIn(operation: ScenarioOperation): { name: string; unnamed: boolean }[] {
  const names: { name: string; unnamed: boolean }[] = [];
  const named = namedProject(operation);
  if (named) names.push({ name: named, unnamed: false });
  else if (needsProject(operation.action)) names.push({ name: DEFAULT_PROJECT_NAME, unnamed: true });
  if (operation.action === "reallocation" && (operation.projects?.length ?? 0) >= 2) {
    for (const name of (operation.projects ?? []).slice(0, 2)) {
      if (name.trim()) names.push({ name, unnamed: false });
    }
  }
  for (const subOp of operation.sub_operations ?? []) names.push(...projectNamesIn(subOp));
  return names;
}

/**
 * The project an operation runs on. A project-level action with no project
 * named runs on the default project; burn_rate_check and margin_analysis with
 * none named stay portfolio-wide (null).
 */
function resolveTarget(
  operation: ScenarioOperation,
  portfolio: PortfolioSnapshot
): ProjectSnapshot | null {
  const name = namedProject(operation);
  if (name) return resolveProject(name, portfolio);
  return needsProject(operation.action) ? findDefaultProject(portfolio) : null;
}

/**
 * Add a default project for each name the operation uses that the portfolio
 * doesn't have, so every handler runs against a real project instead of
 * erroring or borrowing the first one. Ids are negative so they can't clash
 * with database rows.
 * Longer names go first, so "Omega" and "Project Omega" are one new project in
 * either order, and a name that has resolved can't become ambiguous when a
 * later one is added.
 */
function withDefaultProjects(
  operation: ScenarioOperation,
  portfolio: PortfolioSnapshot,
  asOfDate: Date,
  warnings: string[]
): PortfolioSnapshot {
  const added: ProjectSnapshot[] = [];
  let nextId = Math.min(0, ...portfolio.projects.map(p => p.id)) - 1;
  const wordCount = (name: string) => new Set(wordsIn(name)).size;
  const names = projectNamesIn(operation).sort(
    (a, b) => Number(b.unnamed) - Number(a.unnamed) || wordCount(b.name) - wordCount(a.name)
  );
  for (const { name, unnamed } of names) {
    const known = { ...portfolio, projects: [...portfolio.projects, ...added] };
    if (unnamed ? findDefaultProject(known) : resolveProject(name, known)) continue;
    added.push(defaultProject(name, nextId--, asOfDate));
    warnings.push(
      unnamed
        ? `No project was named, so this models a new project "${name}" with no budget, spend or staff.`
        : `No project named "${name}" in the portfolio, so this models it as a new project with no budget, spend or staff.`
    );
  }
  return added.length > 0 ? { ...portfolio, projects: [...portfolio.projects, ...added] } : portfolio;
}

// ─── Metric Computation Helpers ──────────────────────────────────────────────

function computeState(staffing: StaffingRecord[], project: ProjectSnapshot, asOf?: Date) {
  const labor = calcProjectLabor(staffing);
  const margin = calcProjectMarginFromLabor(labor);
  const budget = calcBudgetMetrics(project, labor.monthly_cost, asOf);
  return { labor, margin, budget };
}

/** Build a minimal error ScenarioResult (no financials) */
function errorResult(
  operation: ScenarioOperation,
  timestamp: string,
  errorMsg: string
): ScenarioResult {
  return {
    operation,
    timestamp,
    projects_involved: [],
    current: {
      labor: {
        monthly_cost: 0, monthly_revenue: 0, annual_cost: 0, annual_revenue: 0,
        blended_cost_rate: 0, blended_bill_rate: 0, fte_count: 0, headcount: 0,
      },
      margin: {
        margin_pct: 0, margin_dollars_monthly: 0, margin_dollars_annual: 0,
        gross_margin_pct: 0, contribution_margin: 0, net_direct_labor_multiplier: 0,
      },
      budget: {
        monthly_burn_rate: 0, remaining_budget: 0, months_remaining: 0,
        budget_exhaustion_date: "N/A", annual_run_rate: 0,
      },
    },
    error: errorMsg,
    warnings: [errorMsg],
  };
}

// ─── Main Executor ───────────────────────────────────────────────────────────

/** Execute a scenario operation against a portfolio snapshot.
 *
 *  @param operation - The structured scenario operation to execute.
 *  @param portfolio - Pre-loaded portfolio snapshot (required).  Callers are
 *    responsible for loading the portfolio via `loadPortfolioSnapshot()` from
 *    `server/loaders.ts` before calling this function.  Keeping DB I/O out of
 *    the engine makes the calculation functions pure and fully testable without
 *    filesystem access.
 *    A project the operation names that the snapshot doesn't have, or none
 *    for a project-level action, is modelled as a new project with default
 *    values (see `defaultProject`). It is not saved.
 *  @param asOfDate - Reference date for time-dependent calculations (timeline
 *    extension, EVM planned value, budget exhaustion date).  Defaults to the
 *    current wall-clock time when omitted.  Pass an explicit date in tests and
 *    batch runs to make outputs deterministic.
 */
export function executeScenario(
  operation: ScenarioOperation,
  portfolio: PortfolioSnapshot,
  asOfDate?: Date
): ScenarioResult {
  const warnings: string[] = [];
  const asOf = asOfDate ?? new Date();
  const timestamp = asOf.toISOString();
  portfolio = withDefaultProjects(operation, portfolio, asOf, warnings);

  const targetProject = resolveTarget(operation, portfolio);

  // Route to the appropriate handler
  switch (operation.action) {
    case "burn_rate_check":
    case "margin_analysis":
      return handleAnalysis(operation, portfolio, targetProject, warnings, timestamp, asOfDate);

    case "evm_analysis":
      return withProject(targetProject, operation, timestamp, p =>
        handleEvmAnalysis(operation, p, warnings, timestamp, asOfDate));

    case "swap":
    case "add":
    case "remove":
    case "rate_change":
    case "hours_change":
      return withProject(targetProject, operation, timestamp, p =>
        handleStaffingChange(operation, portfolio, p, warnings, timestamp, asOfDate));

    case "timeline_extension":
      return withProject(targetProject, operation, timestamp, p =>
        handleTimelineExtension(operation, p, warnings, timestamp, asOfDate));

    case "unexpected_cost":
      return withProject(targetProject, operation, timestamp, p =>
        handleUnexpectedCost(operation, p, warnings, timestamp, asOfDate));

    case "reallocation":
      return handleReallocation(operation, portfolio, warnings, timestamp, asOfDate);

    case "what_if_composite":
      return handleComposite(operation, portfolio, targetProject, warnings, timestamp, asOfDate);

    default: {
      // Exhaustiveness guard: TypeScript will flag any unhandled action enum value
      // added to ScenarioOperation in the future.
      const _exhaustive: never = operation.action;
      void _exhaustive;
      warnings.push(`Unknown action: ${String(operation.action)}. Defaulting to burn rate check.`);
      return handleAnalysis(
        { ...operation, action: "burn_rate_check" },
        portfolio, targetProject, warnings, timestamp, asOfDate
      );
    }
  }
}

// ─── Handlers ────────────────────────────────────────────────────────────────

/**
 * Run a project-level handler. executeScenario adds a default project for
 * every name it looks up, so the error branch only fires if resolution
 * disagrees with itself.
 */
function withProject(
  project: ProjectSnapshot | null,
  operation: ScenarioOperation,
  timestamp: string,
  run: (project: ProjectSnapshot) => ScenarioResult
): ScenarioResult {
  return project ? run(project) : errorResult(operation, timestamp, `Could not resolve project "${operation.project ?? DEFAULT_PROJECT_NAME}".`);
}

function handleAnalysis(
  operation: ScenarioOperation,
  portfolio: PortfolioSnapshot,
  targetProject: ProjectSnapshot | null,
  warnings: string[],
  timestamp: string,
  asOf?: Date
): ScenarioResult {
  if (targetProject) {
    const current = computeState(targetProject.staffing, targetProject, asOf);
    if (current.labor.headcount === 0) {
      warnings.push(`${targetProject.name} has no active staffing.`);
    }

    return {
      operation,
      timestamp,
      project_name: targetProject.name,
      projects_involved: [targetProject.name],
      current,
      utilization: calcUtilization(targetProject.staffing),
      warnings,
    };
  }

  // Portfolio-level analysis
  const allStaffing = portfolio.projects.flatMap(p => p.staffing);
  const totalLabor = calcProjectLabor(allStaffing);
  const totalMargin = calcProjectMarginFromLabor(totalLabor);

  // Single-pass portfolio metrics (avoids redundant calcProjectLabor per project)
  const pm = calcPortfolioMetrics(portfolio.projects);

  // Flag projects with < 3 months remaining
  for (const s of pm.project_summaries) {
    if (s.months_remaining > 0 && s.months_remaining < 3) {
      warnings.push(`${s.name}: only ${s.months_remaining.toFixed(1)} months of budget remaining.`);
    }
  }

  return {
    operation,
    timestamp,
    projects_involved: portfolio.projects.map(p => p.name),
    current: {
      labor: totalLabor,
      margin: totalMargin,
      budget: {
        monthly_burn_rate: totalLabor.monthly_cost,
        remaining_budget: portfolio.projects.reduce(
          (sum, p) => sum + (p.total_budget - p.spent_to_date), 0
        ),
        months_remaining: 0, // not meaningful at portfolio level
        budget_exhaustion_date: "N/A",
        annual_run_rate: totalLabor.monthly_cost * 12,
      },
    },
    portfolio: {
      total_burn: pm.total_burn,
      total_margin_pct: pm.total_margin_pct,
      total_margin_dollars: pm.total_margin_dollars,
      project_summaries: pm.project_summaries,
    },
    utilization: calcUtilization(allStaffing),
    warnings,
  };
}

function handleEvmAnalysis(
  operation: ScenarioOperation,
  targetProject: ProjectSnapshot,
  warnings: string[],
  timestamp: string,
  asOfDate?: Date
): ScenarioResult {
  const current = computeState(targetProject.staffing, targetProject, asOfDate);

  // EVM estimation
  const bac = targetProject.total_budget;
  const ac = targetProject.spent_to_date;
  const pv = calcPlannedValue(targetProject, asOfDate);

  // Percent-complete source: prefer an explicit value from the project record;
  // fall back to the spend-ratio proxy (AC / BAC) when none is provided.
  //
  // DISCLOSURE — spend-ratio proxy limitation:
  // When percent_complete is absent, this engine estimates physical progress as
  // (AC / BAC) × 100 — i.e. it treats the fraction of budget consumed as a
  // stand-in for the fraction of work completed. This makes EV a direct
  // function of AC, which has two analytical consequences readers should be
  // aware of:
  //   • CPI (EV / AC) is mathematically pulled toward 1.0 regardless of true
  //     cost efficiency, because EV ≈ AC when the proxy is used.
  //   • SPI (EV / PV) reflects spend pace relative to the schedule baseline,
  //     not independent physical progress. If a project is overspending ahead
  //     of schedule, SPI can read > 1 even when deliverables are behind.
  // CPI and SPI are therefore not independent signals under this proxy. They
  // should be interpreted as spend-pace indicators, not true performance
  // indices, unless an explicit percent_complete is supplied.
  const rawPct = targetProject.percent_complete;
  const percentComplete = rawPct !== undefined
    ? Math.max(0, Math.min(100, rawPct))   // clamp caller-supplied value to [0, 100]
    : bac > 0 ? (ac / bac) * 100 : 0;     // spend-ratio proxy fallback (see disclosure above)
  const ev = calcEarnedValue(percentComplete, bac);

  const evm = calcEvm(bac, ac, pv, ev);

  // Warn only on a real index below 1. A null index (zero denominator) is
  // "not computable" and stays silent; a true 0 (spent, no progress) warns.
  if (evm.cpi !== null && evm.cpi < 1) warnings.push(`CPI ${evm.cpi.toFixed(2)} < 1: project is over budget.`);
  if (evm.spi !== null && evm.spi < 1) warnings.push(`SPI ${evm.spi.toFixed(2)} < 1: project is behind schedule.`);

  return {
    operation,
    timestamp,
    project_name: targetProject.name,
    projects_involved: [targetProject.name],
    current,
    evm,
    warnings,
  };
}

function handleStaffingChange(
  operation: ScenarioOperation,
  portfolio: PortfolioSnapshot,
  targetProject: ProjectSnapshot,
  warnings: string[],
  timestamp: string,
  asOf?: Date
): ScenarioResult {
  const beforeStaffing = targetProject.staffing;
  const before = computeState(beforeStaffing, targetProject, asOf);

  // Apply the mutation
  let afterStaffing: StaffingRecord[];
  switch (operation.action) {
    case "swap":
      afterStaffing = applySwap(
        beforeStaffing, portfolio.labor_categories,
        operation.remove, operation.add,
        targetProject.id, targetProject.name, warnings
      );
      break;
    case "add":
      afterStaffing = applyAdd(
        beforeStaffing, portfolio.labor_categories,
        operation.add, targetProject.id, targetProject.name, warnings
      );
      break;
    case "remove":
      afterStaffing = applyRemove(beforeStaffing, operation.remove, warnings);
      break;
    case "rate_change":
      afterStaffing = applyRateChange(beforeStaffing, operation.rate_changes, warnings);
      break;
    case "hours_change":
      afterStaffing = applyHoursChange(beforeStaffing, operation.hours_changes, warnings);
      break;
    default:
      afterStaffing = beforeStaffing;
  }

  const after = computeState(afterStaffing, targetProject, asOf);
  const impact = calcScenarioImpact(before, after);

  // Generate warnings
  if (after.budget.months_remaining > 0 && after.budget.months_remaining < 3) {
    warnings.push(`After this change, only ${after.budget.months_remaining.toFixed(1)} months of budget remaining.`);
  }
  if (after.margin.margin_pct < 0) {
    warnings.push("This change results in a negative margin.");
  }
  if (after.budget.remaining_budget < 0) {
    warnings.push("Budget is already exhausted.");
  }

  return {
    operation,
    timestamp,
    project_name: targetProject.name,
    projects_involved: [targetProject.name],
    current: before,
    projected: after,
    impact,
    warnings,
  };
}

function handleTimelineExtension(
  operation: ScenarioOperation,
  targetProject: ProjectSnapshot,
  warnings: string[],
  timestamp: string,
  asOfDate?: Date
): ScenarioResult {
  const current = computeState(targetProject.staffing, targetProject, asOfDate);
  const extensionResult = calcTimelineExtensionImpact(
    targetProject,
    current.labor.monthly_cost,
    operation.extension_months,
    operation.new_end_date,
    asOfDate
  );

  if (extensionResult.budget_gap > 0) {
    warnings.push(`Extension creates a budget gap of $${extensionResult.budget_gap.toFixed(0)}.`);
  }

  // Every field of this handler's impact block is a literal 0 except
  // months_remaining_delta, and that one is 0 too: calcBudgetMetrics derives
  // months_remaining from remaining budget over monthly burn (budget.ts) and
  // never reads end_date, so moving the date cannot move it. A no-op extension
  // is therefore byte-identical to a real one in the impact table, and the
  // caller has no way to tell them apart. Say so rather than let a zero pass
  // for an answer.
  if (extensionResult.additional_months <= 0) {
    warnings.push(
      `New end date ${extensionResult.new_end_date} is not later than the current end date ` +
      `${targetProject.end_date}; the timeline was not extended.`
    );
  }

  // Projected budget after extension
  const projectedBudget = calcBudgetMetrics(
    { ...targetProject, end_date: extensionResult.new_end_date },
    current.labor.monthly_cost,
    asOfDate
  );

  return {
    operation,
    timestamp,
    project_name: targetProject.name,
    projects_involved: [targetProject.name],
    current,
    projected: {
      labor: current.labor, // staffing unchanged
      margin: current.margin, // margin unchanged
      budget: projectedBudget,
    },
    impact: {
      cost_delta_monthly: 0,
      cost_delta_annual: 0,
      revenue_delta_monthly: 0,
      revenue_delta_annual: 0,
      margin_delta_pct: 0,
      margin_delta_dollars_monthly: 0,
      burn_rate_delta: 0,
      burn_rate_delta_pct: 0,
      months_remaining_delta: projectedBudget.months_remaining - current.budget.months_remaining,
      headcount_delta: 0,
      fte_delta: 0,
    },
    warnings,
  };
}

function handleUnexpectedCost(
  operation: ScenarioOperation,
  targetProject: ProjectSnapshot,
  warnings: string[],
  timestamp: string,
  asOf?: Date
): ScenarioResult {
  const current = computeState(targetProject.staffing, targetProject, asOf);
  const costResult = calcUnexpectedCostImpact(
    targetProject,
    current.labor.monthly_cost,
    operation.additional_costs
  );

  if (costResult.new_months_remaining > 0 && costResult.new_months_remaining < 3) {
    warnings.push(`After these costs, only ${costResult.new_months_remaining.toFixed(1)} months of budget remaining.`);
  }

  const newBurn = current.labor.monthly_cost + costResult.total_recurring_monthly;
  const projectedBudget = calcBudgetMetrics(
    {
      ...targetProject,
      spent_to_date: targetProject.spent_to_date + costResult.total_one_time,
    },
    newBurn,
    asOf
  );

  return {
    operation,
    timestamp,
    project_name: targetProject.name,
    projects_involved: [targetProject.name],
    current,
    projected: {
      labor: {
        ...current.labor,
        monthly_cost: newBurn,
        annual_cost: newBurn * 12,
      },
      margin: current.margin,
      budget: projectedBudget,
    },
    impact: {
      cost_delta_monthly: costResult.total_recurring_monthly,
      cost_delta_annual: costResult.total_recurring_monthly * 12 + costResult.total_one_time,
      revenue_delta_monthly: 0,
      revenue_delta_annual: 0,
      margin_delta_pct: 0,
      margin_delta_dollars_monthly: -costResult.total_recurring_monthly,
      burn_rate_delta: costResult.total_recurring_monthly,
      burn_rate_delta_pct: current.labor.monthly_cost > 0
        ? (costResult.total_recurring_monthly / current.labor.monthly_cost) * 100
        : 0,
      months_remaining_delta: projectedBudget.months_remaining - current.budget.months_remaining,
      headcount_delta: 0,
      fte_delta: 0,
    },
    warnings,
  };
}

function handleReallocation(
  operation: ScenarioOperation,
  portfolio: PortfolioSnapshot,
  warnings: string[],
  timestamp: string,
  asOf?: Date
): ScenarioResult {
  const projectNames = operation.projects ?? [];
  if (projectNames.length < 2) {
    warnings.push("Reallocation requires at least 2 projects.");
    return handleAnalysis(
      { ...operation, action: "burn_rate_check" },
      portfolio, null, warnings, timestamp, asOf
    );
  }

  const [fromName, toName] = projectNames;
  if (!fromName || !toName) {
    return errorResult(operation, timestamp, "Reallocation requires exactly two resolvable project names.");
  }
  const fromProject = resolveProject(fromName, portfolio);
  const toProject = resolveProject(toName, portfolio);

  if (!fromProject || !toProject) {
    warnings.push("Could not resolve one or both projects for reallocation.");
    return handleAnalysis(
      { ...operation, action: "burn_rate_check" },
      portfolio, null, warnings, timestamp, asOf
    );
  }

  // Both names can resolve to the same project ("Alpha", "Project Alpha").
  // Running it as a move would report only the remove half, and the composite
  // replay would apply the remove and drop the add.
  if (fromProject.id === toProject.id) {
    warnings.push(
      `Reallocation needs two different projects; "${fromName}" and "${toName}" both resolved to "${fromProject.name}".`
    );
    return handleAnalysis(
      { ...operation, action: "burn_rate_check" },
      portfolio, null, warnings, timestamp, asOf
    );
  }

  // Apply remove from source, add to destination
  const fromBefore = computeState(fromProject.staffing, fromProject, asOf);
  const toBefore = computeState(toProject.staffing, toProject, asOf);

  const fromAfterStaffing = applyRemove(fromProject.staffing, operation.remove, warnings);
  const toAfterStaffing = applyAdd(
    toProject.staffing, portfolio.labor_categories,
    operation.add, toProject.id, toProject.name, warnings
  );

  const fromAfter = computeState(fromAfterStaffing, fromProject, asOf);
  const toAfter = computeState(toAfterStaffing, toProject, asOf);

  return {
    operation,
    timestamp,
    projects_involved: [fromProject.name, toProject.name],
    current: fromBefore,
    projected: fromAfter,
    impact: calcScenarioImpact(fromBefore, fromAfter),
    sub_results: [
      {
        operation: { action: "remove", project: fromProject.name, remove: operation.remove },
        timestamp,
        project_name: fromProject.name,
        projects_involved: [fromProject.name],
        current: fromBefore,
        projected: fromAfter,
        impact: calcScenarioImpact(fromBefore, fromAfter),
        warnings: [],
      },
      {
        operation: { action: "add", project: toProject.name, add: operation.add },
        timestamp,
        project_name: toProject.name,
        projects_involved: [toProject.name],
        current: toBefore,
        projected: toAfter,
        impact: calcScenarioImpact(toBefore, toAfter),
        warnings: [],
      },
    ],
    warnings,
  };
}

function handleComposite(
  operation: ScenarioOperation,
  portfolio: PortfolioSnapshot,
  targetProject: ProjectSnapshot | null,
  warnings: string[],
  timestamp: string,
  asOfDate?: Date
): ScenarioResult {
  if (!operation.sub_operations || operation.sub_operations.length === 0) {
    warnings.push("Composite operation has no sub-operations.");
    return handleAnalysis(
      { ...operation, action: "burn_rate_check" },
      portfolio, targetProject, warnings, timestamp, asOfDate
    );
  }

  // #20: Thread accumulated state through sub-operations.
  // Each sub-op runs against the UPDATED portfolio from the previous sub-op,
  // so two same-project staffing changes see the correct intermediate state.
  let accPortfolio = portfolio;
  const subResults: ScenarioResult[] = [];
  const lastIndex = operation.sub_operations.length - 1;
  for (const [index, subOp] of operation.sub_operations.entries()) {
    const result = executeScenario(subOp, accPortfolio, asOfDate);
    subResults.push(result);
    // A recurring cost raises monthly burn, but burn is derived from staffing
    // and PortfolioSnapshot has no field for non-labor monthly costs, so
    // mergeProjectedState cannot carry it into later sub-ops. Say so rather
    // than let their burn, runway and projected figures read as if it were in.
    const recurringMonthly = subOp.action === "unexpected_cost" && !result.error
      ? result.impact?.cost_delta_monthly ?? 0
      : 0;
    if (index < lastIndex && recurringMonthly > 0) {
      warnings.push(
        `Sub-operation ${index + 1} adds $${recurringMonthly.toFixed(0)}/month in recurring costs ` +
        `that later sub-operations do not include: their burn, runway and projected figures exclude it.`
      );
    }
    // Rebuild portfolio by replaying the sub-op's mutations onto the accumulated snapshot.
    // Pass the resolved canonical names from the result so that abbreviated project
    // names (e.g. "Alpha" → "Project Alpha") are matched correctly in the portfolio.
    accPortfolio = mergeProjectedState(
      accPortfolio,
      subOp,
      result.project_name,
      result.projects_involved.length > 0 ? result.projects_involved : undefined,
      result.operation.action
    );
  }

  // #12: Aggregate impact — sum all non-null impact deltas rather than returning
  // the last sub-result's impact, which gives wrong results for multi-project composites.
  const multiProject = [...new Set(subResults.flatMap(r => r.projects_involved))].length > 1;
  const aggregateImpact = sumImpacts(subResults, multiProject);
  const allWarnings = [...warnings, ...subResults.flatMap(r => r.warnings)];

  // For multi-project composites current/projected are not meaningful aggregates;
  // the individual sub_results carry the per-project before/after state.
  // For single-project composites Before comes from the first sub-result that
  // resolved a project and After from the last one. A sub-op that returns
  // errorResult() (a reallocation without two project names, for example) has
  // a zero state and no projected, which would otherwise show as "Before $0"
  // or drop the delta table.
  const resolved = subResults.filter(r => r.projects_involved.length > 0);
  const firstSubResult = resolved[0];
  const lastSubResult = resolved[resolved.length - 1];
  const current = (multiProject || !firstSubResult)
    ? {
        labor: { monthly_cost: 0, monthly_revenue: 0, annual_cost: 0, annual_revenue: 0, blended_cost_rate: 0, blended_bill_rate: 0, fte_count: 0, headcount: 0 },
        margin: { margin_pct: 0, margin_dollars_monthly: 0, margin_dollars_annual: 0, gross_margin_pct: 0, contribution_margin: 0, net_direct_labor_multiplier: 0 },
        budget: { monthly_burn_rate: 0, remaining_budget: 0, months_remaining: 0, budget_exhaustion_date: "N/A", annual_run_rate: 0 },
      }
    : firstSubResult.current;

  return {
    operation,
    timestamp,
    project_name: targetProject?.name,
    projects_involved: [...new Set(subResults.flatMap(r => r.projects_involved))],
    current,
    projected: multiProject ? undefined : lastSubResult?.projected,
    impact: aggregateImpact,
    sub_results: subResults,
    warnings: allWarnings,
  };
}

// ─── Composite helpers ────────────────────────────────────────────────────────

/**
 * After a sub-operation in a composite, rebuild the portfolio by re-applying
 * the staffing mutation to the affected project.  This ensures the next
 * sub-operation sees the accumulated mutations rather than the original snapshot
 * — fixing the "same-project sub-ops see un-mutated state" bug (#20).
 *
 * Non-staffing mutations: a one-time unexpected cost is replayed as a higher
 * spent_to_date and a timeline extension as a later end_date. A recurring cost
 * is NOT replayed: monthly burn is derived from staffing and PortfolioSnapshot
 * has no field for non-labor monthly costs, so handleComposite warns instead.
 *
 * Since ScenarioResult doesn't carry the raw afterStaffing array, we re-derive
 * the updated staffing by replaying the same apply* functions used in the handler.
 *
 * The apply* calls below deliberately pass no `warnings` array: this is a replay
 * of a sub-operation that already ran through executeScenario, so any no-match
 * warning it produces is already in that sub-result's warnings (and, via
 * handleComposite, in the composite's). Threading one in here would duplicate
 * every such warning.
 */
/**
 * Rebuild the accumulated portfolio state after a sub-operation completes.
 *
 * @param resolvedProjectName - The canonical project name returned by executeScenario
 *   in result.project_name.  When provided this takes priority over subOp.project
 *   because executeScenario already ran fuzzy/abbreviation matching, so
 *   "Alpha" → "Project Alpha".  Passing the raw subOp.project string here
 *   breaks later sub-ops when the user supplied an abbreviated name.
 * @param resolvedProjectsInvolved - For reallocation sub-ops: the resolved canonical
 *   project names from result.projects_involved, used instead of subOp.projects.
 * @param executedAction - The action the handler actually ran, from
 *   result.operation.action.  A reallocation that falls back to a portfolio-wide
 *   analysis reports a different action, so the roster change must not be replayed.
 */
function mergeProjectedState(
  portfolio: PortfolioSnapshot,
  subOp: ScenarioOperation,
  resolvedProjectName?: string,
  resolvedProjectsInvolved?: string[],
  executedAction?: ScenarioOperation["action"]
): PortfolioSnapshot {
  // Prefer the resolved canonical name; fall back to the raw op name only
  // when resolution wasn't available (e.g. direct calls from tests).
  const projectName = resolvedProjectName ?? subOp.project;
  switch (subOp.action) {
    case "swap":
    case "add":
    case "remove":
    case "rate_change":
    case "hours_change":
      return updateNamedProject(portfolio, projectName, p => ({
        ...p,
        staffing: replayStaffing(p, subOp, portfolio.labor_categories),
      }));
    case "unexpected_cost":
      return replayUnexpectedCost(portfolio, subOp, projectName);
    case "timeline_extension":
      return replayTimelineExtension(portfolio, subOp, projectName);
    case "reallocation":
      return replayReallocation(portfolio, subOp, resolvedProjectsInvolved, executedAction);
    default:
      // Analysis-only or composite — no staffing state change to propagate
      return portfolio;
  }
}

/**
 * Apply `update` to the one project named `projectName` (case-insensitive).
 * A missing name or "all" names no single project, so the portfolio is
 * returned unchanged.
 */
function updateNamedProject(
  portfolio: PortfolioSnapshot,
  projectName: string | undefined,
  update: (project: ProjectSnapshot) => ProjectSnapshot
): PortfolioSnapshot {
  if (!projectName || projectName.toLowerCase() === "all") return portfolio;
  const target = projectName.toLowerCase();
  const projects = portfolio.projects.map(p => (p.name.toLowerCase() === target ? update(p) : p));
  return { ...portfolio, projects };
}

/** Replay one staffing action on a project's roster. */
function replayStaffing(
  project: ProjectSnapshot,
  subOp: ScenarioOperation,
  laborCategories: PortfolioSnapshot["labor_categories"]
): StaffingRecord[] {
  switch (subOp.action) {
    case "swap":
      return applySwap(project.staffing, laborCategories, subOp.remove, subOp.add, project.id, project.name);
    case "add":
      return applyAdd(project.staffing, laborCategories, subOp.add, project.id, project.name);
    case "remove":
      return applyRemove(project.staffing, subOp.remove);
    case "rate_change":
      return applyRateChange(project.staffing, subOp.rate_changes);
    case "hours_change":
      return applyHoursChange(project.staffing, subOp.hours_changes);
    default:
      return project.staffing;
  }
}

/**
 * Patch spent_to_date for one-time costs so later sub-ops see the correct
 * budget. Recurring costs are not replayed; handleComposite warns about them.
 */
function replayUnexpectedCost(
  portfolio: PortfolioSnapshot,
  subOp: ScenarioOperation,
  projectName: string | undefined
): PortfolioSnapshot {
  const additionalOneTime = (subOp.additional_costs ?? [])
    .filter(c => !c.is_recurring)
    .reduce((s, c) => s + c.amount, 0);
  if (additionalOneTime === 0) return portfolio;
  return updateNamedProject(portfolio, projectName, p => ({
    ...p,
    spent_to_date: p.spent_to_date + additionalOneTime,
  }));
}

/**
 * Replay the new end date so later sub-ops (EVM planned value, a second
 * extension) see the extended timeline. Only when the end date actually moves
 * later: otherwise the handler warned "the timeline was not extended", and the
 * replay must agree with that.
 */
function replayTimelineExtension(
  portfolio: PortfolioSnapshot,
  subOp: ScenarioOperation,
  projectName: string | undefined
): PortfolioSnapshot {
  return updateNamedProject(portfolio, projectName, p => {
    const extension = calcTimelineExtensionImpact(p, 0, subOp.extension_months, subOp.new_end_date);
    return extension.additional_months > 0 ? { ...p, end_date: extension.new_end_date } : p;
  });
}

/**
 * Replay remove from source, add to destination.
 *
 * Resolved project names (from ScenarioResult.projects_involved) win over the
 * raw subOp.projects strings, so abbreviated names fuzzy-matched during
 * execution are applied here too.
 *
 * When handleReallocation cannot perform the move (fewer than 2 names, or a
 * name that does not resolve) it falls back to a portfolio-wide analysis whose
 * projects_involved lists EVERY project, so the first two entries would be
 * unrelated projects. The fallback result carries the substituted action
 * (burn_rate_check), which is a stronger signal than counting names or
 * resolved projects: it is exactly "the handler did not reallocate". Direct
 * callers that omit executedAction keep the length guard.
 */
function replayReallocation(
  portfolio: PortfolioSnapshot,
  subOp: ScenarioOperation,
  resolvedProjectsInvolved: string[] | undefined,
  executedAction: ScenarioOperation["action"] | undefined
): PortfolioSnapshot {
  if (executedAction !== undefined && executedAction !== "reallocation") return portfolio;
  if ((subOp.projects?.length ?? 0) < 2) return portfolio;
  const resolvedNames = resolvedProjectsInvolved ?? subOp.projects ?? [];
  const fromName = resolvedNames[0];
  const toName = resolvedNames[1];
  if (!fromName || !toName) return portfolio;
  const projects = portfolio.projects.map(p => {
    if (p.name.toLowerCase() === fromName.toLowerCase()) {
      return { ...p, staffing: applyRemove(p.staffing, subOp.remove) };
    }
    if (p.name.toLowerCase() === toName.toLowerCase()) {
      return { ...p, staffing: applyAdd(p.staffing, portfolio.labor_categories, subOp.add, p.id, p.name) };
    }
    return p;
  });
  return { ...portfolio, projects };
}

/**
 * Sum all non-null impact deltas across sub-results to form the composite
 * aggregate (#12).
 *
 * @param multiProject - When true the composite spans more than one project.
 *   In that case, margin_delta_pct and burn_rate_delta_pct are intentionally
 *   omitted from the aggregate: percentage-point deltas from *different*
 *   projects are not additive — summing them yields a dimensionless-meaningless
 *   number.  Dollar/headcount/fte deltas ARE additive across projects and are
 *   always summed.
 *
 *   months_remaining_delta is also omitted for multi-project composites: each
 *   project has its own remaining budget, so the sum of per-project month
 *   changes is not a coherent portfolio-level figure.
 *
 *   For single-project composites all fields are summed normally (valid).
 */
function sumImpacts(subResults: ScenarioResult[], multiProject: boolean): ScenarioImpact {
  const impacts = subResults
    .map(r => r.impact)
    .filter((i): i is ScenarioImpact => i != null);

  return {
    cost_delta_monthly: impacts.reduce((s, i) => s + i.cost_delta_monthly, 0),
    cost_delta_annual: impacts.reduce((s, i) => s + i.cost_delta_annual, 0),
    revenue_delta_monthly: impacts.reduce((s, i) => s + i.revenue_delta_monthly, 0),
    revenue_delta_annual: impacts.reduce((s, i) => s + i.revenue_delta_annual, 0),
    // Percentage-point deltas are not additive across projects; omit for multi-project.
    margin_delta_pct: multiProject ? undefined : impacts.reduce((s, i) => s + (i.margin_delta_pct ?? 0), 0),
    margin_delta_dollars_monthly: impacts.reduce((s, i) => s + i.margin_delta_dollars_monthly, 0),
    burn_rate_delta: impacts.reduce((s, i) => s + i.burn_rate_delta, 0),
    // Percentage-point deltas are not additive across projects; omit for multi-project.
    burn_rate_delta_pct: multiProject ? undefined : impacts.reduce((s, i) => s + (i.burn_rate_delta_pct ?? 0), 0),
    // months_remaining is per-project; summing across projects is not meaningful.
    months_remaining_delta: multiProject ? 0 : impacts.reduce((s, i) => s + i.months_remaining_delta, 0),
    headcount_delta: impacts.reduce((s, i) => s + i.headcount_delta, 0),
    fte_delta: impacts.reduce((s, i) => s + i.fte_delta, 0),
  };
}
