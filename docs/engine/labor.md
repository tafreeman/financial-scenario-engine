# Labor

`labor.ts` calculates the labor cost and billable revenue of a staffing list, both for each individual person and for the project as a whole.

Every downstream calculation, from margin through budget runway, is derived from these results. Monthly figures are computed with `WEEKS_PER_MONTH` (52 / 12, about 4.333), while annual figures are computed with 52 weeks. Because no intermediate rounding is applied, a 40-hour week at a $165 cost rate yields exactly $28,600 in monthly labor cost rather than the $28,578 you'd get by rounding to 4.33 weeks.

## Per-person functions

| Function | Formula |
|----------|---------|
| `monthlyCost(costRate, hoursPerWeek)` | `costRate × hoursPerWeek × WEEKS_PER_MONTH` |
| `monthlyRevenue(billRate, hoursPerWeek)` | `billRate × hoursPerWeek × WEEKS_PER_MONTH` |
| `annualCost(costRate, hoursPerWeek)` | `costRate × hoursPerWeek × 52` |
| `annualRevenue(billRate, hoursPerWeek)` | `billRate × hoursPerWeek × 52` |
| `loadedCost(baseCost, overheadMultiplier)` | `baseCost × overheadMultiplier` |
| `fte(hoursPerWeek)` | `hoursPerWeek / 40` |

Use these when you need the figures for an individual staffing record. The `fte` function expresses weekly hours as a full-time equivalent, so a value of 1 corresponds to a 40-hour work week. `loadedCost` applies an overhead multiplier to a base cost to give the fully loaded cost.

```typescript
import { monthlyCost, annualRevenue } from "./engine/index.js";

monthlyCost(165, 40);    // → 28600 (165 × 40 × 52/12)
annualRevenue(225, 40);  // → 468000
```

## Aggregate functions

These operate on an entire `StaffingRecord[]`, so you obtain a project's aggregate totals without writing the iteration yourself. A blended rate is the project's overall hourly rate, expressed in dollars, weighted by the hours each person is allocated.

| Function | Returns |
|----------|---------|
| `calcBlendedCostRate(staffing)` | `Σ(cost_rate × hours) / Σ(hours)`; 0 for an empty list |
| `calcBlendedBillRate(staffing)` | `Σ(bill_rate × hours) / Σ(hours)`; 0 for an empty list |
| `calcTotalFTE(staffing)` | `Σ(hours) / 40` |
| `calcProjectLabor(staffing)` | A `LaborMetrics` object (below) |

`calcProjectLabor` aggregates a `StaffingRecord[]` in a single pass, so for three staffing records (40 h at cost 165 / bill 225, 40 h at 130 / 180, 20 h at 110 / 150) it returns:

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

An empty list gives zeros. The blended rates are weighted by hours rather than averaged per person, so a part-time team member contributes proportionally less to the figure than a full-time one.
