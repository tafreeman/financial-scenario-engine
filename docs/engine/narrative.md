# Narrative

`narrative.ts` turns a `ScenarioResult` into a markdown write-up. It uses templates, so there's no LLM call and the same result always gives the same text.

The V2 endpoint uses it by default. It's skipped with `skip_narrative`, and replaced by LLM narration with `use_llm_narrative: true`.

## `generateNarrative(result)`

Takes a `ScenarioResult`, returns a markdown string. It isn't re-exported from `engine/index.ts`, so import it from the module:

```typescript
import { generateNarrative } from "./engine/narrative.js";

const markdown = generateNarrative(result);
```

## Sections

The write-up has a fixed order, and a section is left out when there's nothing to put in it. That keeps a simple burn-rate check from carrying empty tables.

Each appears only when the result has the data for it.

| Heading | Appears when |
|---------|--------------|
| Impact Summary | Always |
| Financial Delta | The result has a `projected` state |
| Portfolio Overview | The result has `portfolio` |
| Earned Value Metrics | The result has `evm` |
| Key Observations | There's anything to say |
| Risks | There are warnings or flagged risks |
| Recommendation | Always |

Dollar amounts are rounded to whole dollars and percentages to one decimal. EVM indices that can't be computed print as "n/a".

Here's the swap from the Scenarios page, as rendered (as of 2026-06-01):

```markdown
## Impact Summary
This **Staffing Swap** on **Alpha** would result in a monthly cost increase of **$16,467**. Margin would improve by **0.6%** percentage points. Net headcount change: **+1**. Budget runway would reduce by **2.8 months**.

## Financial Delta
| Metric | Before | After | Change |
|--------|--------|-------|--------|
| Monthly Cost | $60,667 | $77,133 | +$16,467 |
| Monthly Revenue | $83,200 | $106,600 | +$23,400 |
| Margin % | 27.1% | 27.6% | +0.6% |
| Burn Rate / Mo | $60,667 | $77,133 | +$16,467 |
| Months Remaining | 13.2 | 10.4 | -2.8 |
| Headcount | 3 | 4 | +1 |
| FTE | 2.5 | 3.5 | +1.0 |

## Key Observations
- Cost increases but margin improves — the additional revenue outpaces the cost.
- Burn rate changes significantly (+27.1%) — monitor budget runway closely.
- Current margin of 27.1% is below typical target of 30%.

## Recommendation
This change significantly reduces budget runway — **consider alternatives** that achieve the same goal with lower cost impact.
```
