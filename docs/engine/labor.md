# Labor

`labor.ts` calculates the cost and revenue of a staffing list, both for each individual person and for the project as a whole.

Everything downstream, from margin through budget runway, is derived from these calculations. Monthly figures use `WEEKS_PER_MONTH` (52 / 12, about 4.333), while annual figures use 52 weeks. Because nothing is rounded, a 40-hour week at a $165 cost rate produces exactly $28,600 per month rather than the $28,578 you'd get by rounding to 4.33 weeks.

## Per-person functions

| Function | Formula |
|----------|---------|
| `monthlyCost(costRate, hoursPerWeek)` | `costRate × hoursPerWeek × WEEKS_PER_MONTH` |
| `monthlyRevenue(billRate, hoursPerWeek)` | `billRate × hoursPerWeek × WEEKS_PER_MONTH` |
| `annualCost(costRate, hoursPerWeek)` | `costRate × hoursPerWeek × 52` |
| `annualRevenue(billRate, hoursPerWeek)` | `billRate × hoursPerWeek × 52` |
| `loadedCost(baseCost, overheadMultiplier)` | `baseCost × overheadMultiplier` |
| `fte(hoursPerWeek)` | `hoursPerWeek / 40` |

Use these when you need the figures for a single person. The `fte` function expresses hours as a full-time equivalent, so a value of 1 means 40 hours a week, and `loadedCost` applies an overhead multiplier to a base cost to give the fully loaded cost.

```typescript
import { monthlyCost, annualRevenue } from "./engine/index.js";

monthlyCost(165, 40);    // → 28600 (165 × 40 × 52/12)
annualRevenue(225, 40);  // → 468000
```

## Aggregate functions

These work on a whole `StaffingRecord[]`, so you get a project's totals without writing the loop yourself. A blended rate is the project's overall hourly rate in dollars, weighted by each person's hours.

| Function | Returns |
|----------|---------|
| `calcBlendedCostRate(staffing)` | `Σ(cost_rate × hours) / Σ(hours)`; 0 for an empty list |
| `calcBlendedBillRate(staffing)` | `Σ(bill_rate × hours) / Σ(hours)`; 0 for an empty list |
| `calcTotalFTE(staffing)` | `Σ(hours) / 40` |
| `calcProjectLabor(staffing)` | A `LaborMetrics` object (below) |

`calcProjectLabor` sums a `StaffingRecord[]` in one pass, so for three people (40 h at cost 165 / bill 225, 40 h at 130 / 180, 20 h at 110 / 150) it returns:

```typescript
calcProjectLabor(staffing);
// → {
//   monthly_cost: 60666.67,
//   monthly_revenue: 83200,
//   annual_cost: 728000,
//   annual_revenue: 998400,
//   blended_cost_rate: 140,
//   blended_bill_rate: 192,
//   fte_count: 2.5,
//   headcount: 3
// }
```

An empty list gives zeros. The blended rates are weighted by hours rather than averaged per person, so a part-time person influences the figure less than a full-time one.
