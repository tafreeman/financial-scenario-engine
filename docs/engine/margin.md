# Margin

`margin.ts` turns the labor metrics for a project into margin metrics, which tell you how much of the revenue is left after paying the people on it.

## Functions

Margin is the share of revenue retained after direct labor cost. These two functions return it for a project, from a staffing list or from labor metrics you've already computed.

| Function | Input | Output |
|----------|-------|--------|
| `calcProjectMargin(staffing)` | `StaffingRecord[]` | `MarginMetrics` |
| `calcProjectMarginFromLabor(labor)` | `LaborMetrics` | `MarginMetrics` |

`calcProjectMargin` runs `calcProjectLabor` for you, so if you already have the labor metrics, call `calcProjectMarginFromLabor` instead and skip the redundant second computation.

```typescript
import { calcProjectLabor, calcProjectMarginFromLabor } from "./engine/index.js";

const labor = calcProjectLabor(staffing);
const margin = calcProjectMarginFromLabor(labor);
// For the three-person staffing list on the Labor page:
// → {
//   margin_pct: 27.08,
//   margin_dollars_monthly: 22533.33,
//   margin_dollars_annual: 270400,
//   gross_margin_pct: 27.08,
//   contribution_margin: 22533.33,
//   net_direct_labor_multiplier: 1.37
// }
```

## Formulas

The fields overlap on purpose, so callers can use the terminology that fits their context. The `net_direct_labor_multiplier` field is revenue per dollar of labor cost, which is 1.37 in the example above.

| Field | Formula |
|-------|---------|
| `margin_pct` | `(monthly_revenue − monthly_cost) / monthly_revenue × 100` |
| `margin_dollars_monthly` | `monthly_revenue − monthly_cost` |
| `margin_dollars_annual` | `annual_revenue − annual_cost` |
| `gross_margin_pct` | Same as `margin_pct` |
| `contribution_margin` | Same as `margin_dollars_monthly` |
| `net_direct_labor_multiplier` | `monthly_revenue / monthly_cost` |

If revenue or cost is 0, the function returns 0 rather than `NaN` or `Infinity`, because `safeDivide()` handles the zero denominator.

The module also exports these per-person and project helpers for callers that need a single figure: `calcPersonMarginPct`, `calcPersonMarginDollars`, `calcGrossMarginPct`, `calcContributionMargin` and `calcLaborMultiplier`.
