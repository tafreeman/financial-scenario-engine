# Portfolio

`portfolio.ts` aggregates burn rate and margin across projects, so you can see the whole portfolio in a single result instead of iterating over the per-project functions. The executor uses it for portfolio-wide burn and margin checks.

## `calcPortfolioMetrics(projects)`

Takes a `ProjectSnapshot[]`, runs the labor and margin calculations once per project, and returns the totals plus one summary per project.

```typescript
import { calcPortfolioMetrics } from "./engine/index.js";

calcPortfolioMetrics([alpha]);
// alpha: the three-person project from the Labor page,
// budget 1,250,000, spent 450,000
// → {
//   total_burn: 60666.67,
//   total_margin_pct: 27.08,
//   total_margin_dollars: 22533.33,
//   total_revenue: 83200,
//   total_cost: 60666.67,
//   project_summaries: [
//     { name: "Alpha", monthly_burn: 60666.67, margin_pct: 27.08, months_remaining: 13.19 }
//   ]
// }
```

- Burn is the monthly labor cost of a project, and `months_remaining` is its remaining budget divided by that burn.
- `total_margin_pct` comes from summed revenue and cost, so larger projects are weighted more heavily, which means it isn't a simple average of the project percentages.

## Other functions

These are thin wrappers that each return one part of the same result, and bench cost covers people who aren't assigned to a project, who incur cost but generate no billable revenue.

| Function | Returns |
|----------|---------|
| `calcPortfolioBurn(projects)` | `total_burn` |
| `calcPortfolioMargin(projects)` | margin %, margin dollars, revenue, cost |
| `calcProjectSummaries(projects)` | `ProjectSummary[]` |
| `calcBenchCost(benchStaffing)` | `bench_count`, `bench_cost_monthly`, `bench_cost_annual`: cost with no revenue |

Each of these calls `calcPortfolioMetrics`, so if you need more than one of the values, call `calcPortfolioMetrics` directly instead of repeating the per-project work.

`ProjectSummary` is `{ name, monthly_burn, margin_pct, months_remaining }`.
