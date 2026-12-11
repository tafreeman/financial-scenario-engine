# Earned Value Management (EVM)

Earned value management (EVM) compares what you've spent with how much work is done and how much should be done by now. `evm.ts` has the standard calculations: CPI, SPI, CV, SV, three EAC variants, ETC, VAC and TCPI. `calcEvm` bundles them into one `EvmMetrics` object.

## Functions

The inputs are four dollar figures. BAC (budget at completion) is the total budget. AC (actual cost) is spend so far. PV (planned value) is the budget that should be used up by now. EV (earned value) is the budget value of work actually done. CPI and SPI are ratios of EV to cost and to plan: above 1 is good, below 1 means over budget or behind. EAC is the estimated final cost, ETC what's left to spend, VAC the final over/under, and TCPI the CPI you'd need from here to finish on budget.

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

If the end date isn't after the start date, `calcPlannedValue` returns the whole budget.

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

`etc` and `vac` are worked out from `eac_typical`.

## Zero denominators

Indices divide by AC, PV or BAC − AC, and early in a project those can be 0. A zero denominator means "no data", not an index of 0.

- `cpi` is `null` when AC = 0. `spi` is `null` when PV = 0. `tcpi` is `null` when BAC = AC.
- An index of 0 is real when AC > 0 and EV = 0. It stays 0.
- `eac_typical` is `BAC / CPI` only when CPI is a finite number above 0. `eac_mixed` needs CPI × SPI above 0. Otherwise both fall back to `eac_atypical`, so `etc` and `vac` don't come from a bogus 0.
- A warning fires only for a real index below 1. A true CPI of 0 (money spent, no progress) warns. A `null` index doesn't. Narratives print `null` as "n/a".

## Where EV comes from

The functions above take EV as given. `executeScenario` has to produce it, and the project record rarely says how much work is done, so it uses one of two sources.

`executeScenario` for `evm_analysis` needs a named project. It builds EV like this:

1. If the project has `percent_complete`, it is clamped to 0–100 and used: `EV = BAC × percent_complete / 100`.
2. If not, it uses the spend ratio as a stand-in for progress: `EV = BAC × spent_to_date / total_budget`. With a budget of 0, EV is 0.

The spend-ratio stand-in has a catch. EV becomes a function of actual cost, so:

- CPI drifts toward 1.0 whatever the real cost efficiency is.
- SPI shows how fast you're spending against the schedule, not how much work is done.

Under the stand-in, read CPI and SPI as spend-pace signals. For real indices, set `percent_complete` from physical progress, such as milestones or the PM's number. The stand-in fits cost-type contracts, where spend tracks progress. It can be far off for fixed-price or milestone work.
