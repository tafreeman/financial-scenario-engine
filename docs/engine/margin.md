# Margin

`margin.ts` turns labor metrics into margin metrics.

## Functions

Margin is the share of revenue you keep after labor cost. Use these to get it for a project, from either a staffing list or labor metrics you've already computed.

| Function | Input | Output |
|----------|-------|--------|
| `calcProjectMargin(staffing)` | `StaffingRecord[]` | `MarginMetrics` |
| `calcProjectMarginFromLabor(labor)` | `LaborMetrics` | `MarginMetrics` |

`calcProjectMargin` runs `calcProjectLabor` for you. If you already have the labor metrics, call `calcProjectMarginFromLabor` and skip the second pass.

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

The fields overlap on purpose: callers read the name that fits their context. `net_direct_labor_multiplier` is revenue per dollar of labor cost, 1.37 in the example above.

| Field | Formula |
|-------|---------|
| `margin_pct` | `(monthly_revenue − monthly_cost) / monthly_revenue × 100` |
| `margin_dollars_monthly` | `monthly_revenue − monthly_cost` |
| `margin_dollars_annual` | `annual_revenue − annual_cost` |
| `gross_margin_pct` | Same as `margin_pct` |
| `contribution_margin` | Same as `margin_dollars_monthly` |
| `net_direct_labor_multiplier` | `monthly_revenue / monthly_cost` |

If revenue or cost is 0, you get 0 back, not `NaN` or `Infinity`. `safeDivide()` handles that.

The module also exports per-person and project helpers: `calcPersonMarginPct`, `calcPersonMarginDollars`, `calcGrossMarginPct`, `calcContributionMargin` and `calcLaborMultiplier`.
