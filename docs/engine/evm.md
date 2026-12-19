# Earned Value Management (EVM)

Earned value management (EVM) compares actual cost with the work accomplished and the work scheduled to be accomplished by now, which shows whether a project is over budget or behind schedule. `evm.ts` has the standard calculations (CPI, SPI, CV, SV, three EAC variants, ETC, VAC and TCPI), and `calcEvm` bundles them into one `EvmMetrics` object.

## Functions

The inputs are four monetary values. BAC (budget at completion) is the total authorized budget, and AC (actual cost) is the cumulative cost incurred so far. PV (planned value) is the budget scheduled to be consumed by now, while EV (earned value) is the budgeted value of the work actually performed. The cost performance index (CPI) and schedule performance index (SPI) are ratios of EV to actual cost and to planned value, where above 1 is favorable and below 1 indicates a cost overrun or schedule slippage. EAC is the estimate at completion, meaning the projected final cost. ETC is the estimate to complete, meaning the cost still to be incurred. VAC is the variance at completion, meaning the final overrun or underrun. TCPI is the to-complete performance index, which is the CPI you would need from here to finish on budget.

| Function | Description | Formula |
|----------|-------------|---------|
| `calcCPI(ev, ac)` | Cost Performance Index | `EV / AC` |
| `calcSPI(ev, pv)` | Schedule Performance Index | `EV / PV` |
| `calcCV(ev, ac)` | Cost Variance | `EV − AC` |
| `calcSV(ev, pv)` | Schedule Variance | `EV − PV` |
| `calcEACTypical(bac, cpi)` | EAC, variance continues | `BAC / CPI` |
| `calcEACAtypical(ac, bac, ev)` | EAC, variance was one-time | `AC + (BAC − EV)` |
| `calcEACMixed(ac, bac, ev, cpi, spi)` | EAC, cost and schedule variance persist | `AC + (BAC − EV) / (CPI × SPI)` |
| `calcETC(eac, ac)` | Estimate to Complete | `EAC − AC` |
| `calcVAC(bac, eac)` | Variance at Completion | `BAC − EAC` |
| `calcTCPI(bac, ev, ac)` | To-Complete Performance Index | `(BAC − EV) / (BAC − AC)` |
| `calcPlannedValue(project, asOfDate?)` | PV, spread linearly from start to end date | `BAC × elapsed / duration`, clamped to 0–1 |
| `calcEarnedValue(percentComplete, bac)` | EV from a percent (0–100) | `percentComplete / 100 × BAC` |
| `calcEvm(bac, ac, pv, ev)` | All of the above | `EvmMetrics` |

If the end date does not fall after the start date, the project duration is not positive, so `calcPlannedValue` returns the entire budget as planned value.

```typescript
import { calcEvm } from "./engine/index.js";

calcEvm(1250000, 450000, 500000, 450000);
// → {
//   bac: 1250000, ac: 450000, pv: 500000, ev: 450000,
//   cpi: 1, spi: 0.9, cv: 0, sv: -50000,
//   eac_typical: 1250000, eac_atypical: 1250000, eac_mixed: 1338888.89,
//   etc: 800000, vac: 0, tcpi: 1
// }
```

In that output, `etc` and `vac` are calculated from `eac_typical`, so they reflect the typical forecast.

## Zero denominators

Indices divide by AC, PV or BAC − AC, and early in a project those can be 0, so a zero denominator returns `null`, meaning no value, rather than an index of 0.

- `cpi` is `null` when AC = 0, `spi` is `null` when PV = 0, and `tcpi` is `null` when BAC = AC.
- An index of 0 is a legitimate value when AC > 0 and EV = 0, and in that case it stays 0 instead of becoming `null`.
- `eac_typical` is `BAC / CPI` only when CPI is a finite number above 0, and `eac_mixed` needs CPI × SPI above 0. Otherwise both fall back to `eac_atypical`, which keeps `etc` and `vac` from being derived from a spurious 0.
- A warning fires only for a genuine index below 1: a true CPI of 0 (cost incurred, no measurable progress) warns, a `null` index doesn't, and narratives print `null` as "n/a".

## Where EV comes from

The functions above take EV as an input, but `executeScenario` has to produce it, and the project record rarely states the percentage of work completed. For `evm_analysis` it uses the named project, or a new project with default values when none is named or the name isn't in the portfolio, and derives EV from one of two sources, in this order:

1. If the project has `percent_complete`, it is clamped to 0–100 and used: `EV = BAC × percent_complete / 100`.
2. If not, it uses the expenditure ratio as a proxy for progress: `EV = BAC × spent_to_date / total_budget`. With a budget of 0, EV is 0.

The expenditure-ratio proxy has a significant limitation: EV becomes a function of actual cost, so the indices no longer measure what their names suggest.

- CPI drifts toward 1.0 regardless of the project's actual cost performance.
- SPI reflects how quickly the budget is being consumed against the schedule rather than how much work is complete.

Under the proxy, read CPI and SPI as expenditure-rate signals, and for meaningful indices set `percent_complete` from measured physical progress, such as completed milestones or the project manager's estimate. The proxy fits cost-type contracts, where expenditure tracks progress, but it can be far off for fixed-price or milestone work.
