# Portfolio

`portfolio.ts` adds up burn and margin across projects, so you can see the whole book of work in one result instead of calling the per-project functions in a loop. The executor uses it for portfolio-wide burn and margin checks.

## `calcPortfolioMetrics(projects)`

Takes a `ProjectSnapshot[]`. It runs the labor and margin calculations once per project and returns the totals plus one summary per project.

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

- Burn is monthly labor cost. `months_remaining` is remaining budget divided by that burn.
- `total_margin_pct` comes from summed revenue and cost, so bigger projects weigh more. It isn't an average of the project percentages.

## Other functions

These are thin wrappers that return one part of the same result. Bench cost is for people who aren't assigned to a project: they cost money and bill nothing.

| Function | Returns |
|----------|---------|
| `calcPortfolioBurn(projects)` | `total_burn` |
| `calcPortfolioMargin(projects)` | margin %, margin dollars, revenue, cost |
| `calcProjectSummaries(projects)` | `ProjectSummary[]` |
| `calcBenchCost(benchStaffing)` | `bench_count`, `bench_cost_monthly`, `bench_cost_annual`: cost with no revenue |

Each of these calls `calcPortfolioMetrics`, so use `calcPortfolioMetrics` directly if you need more than one.

`ProjectSummary` is `{ name, monthly_burn, margin_pct, months_remaining }`.
