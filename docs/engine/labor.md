# Labor

`labor.ts` works out what a staffing list costs and earns, per person and in total.

Monthly figures use `WEEKS_PER_MONTH` (52 / 12, about 4.333). Annual figures use 52 weeks. Nothing is rounded.

## Per-person functions

| Function | Formula |
|----------|---------|
| `monthlyCost(costRate, hoursPerWeek)` | `costRate × hoursPerWeek × WEEKS_PER_MONTH` |
| `monthlyRevenue(billRate, hoursPerWeek)` | `billRate × hoursPerWeek × WEEKS_PER_MONTH` |
| `annualCost(costRate, hoursPerWeek)` | `costRate × hoursPerWeek × 52` |
| `annualRevenue(billRate, hoursPerWeek)` | `billRate × hoursPerWeek × 52` |
| `loadedCost(baseCost, overheadMultiplier)` | `baseCost × overheadMultiplier` |
| `fte(hoursPerWeek)` | `hoursPerWeek / 40` |

```typescript
import { monthlyCost, annualRevenue } from "./engine/index.js";

monthlyCost(165, 40);    // → 28600 (165 × 40 × 52/12)
annualRevenue(225, 40);  // → 468000
```

## Aggregate functions

| Function | Returns |
|----------|---------|
| `calcBlendedCostRate(staffing)` | `Σ(cost_rate × hours) / Σ(hours)`; 0 for an empty list |
| `calcBlendedBillRate(staffing)` | `Σ(bill_rate × hours) / Σ(hours)`; 0 for an empty list |
| `calcTotalFTE(staffing)` | `Σ(hours) / 40` |
| `calcProjectLabor(staffing)` | A `LaborMetrics` object (below) |

`calcProjectLabor` sums a `StaffingRecord[]` in one pass. Take three people (40 h at cost 165 / bill 225, 40 h at 130 / 180, 20 h at 110 / 150):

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

An empty list gives zeros. Blended rates are weighted by hours, not averaged per person.
