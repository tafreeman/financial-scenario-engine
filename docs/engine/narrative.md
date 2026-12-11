# Narrative

`narrative.ts` turns a `ScenarioResult` into a deterministic markdown narrative generated from fixed templates, so there is no LLM call and identical results always produce identical text.

The V2 endpoint uses this narrative by default, skips it with `skip_narrative`, and swaps in LLM narration with `use_llm_narrative: true`.

## `generateNarrative(result)`

Takes a `ScenarioResult` and returns a markdown string. Because it isn't re-exported from `engine/index.ts`, import it directly from its own module:

```typescript
import { generateNarrative } from "./engine/narrative.js";

const markdown = generateNarrative(result);
```

## Sections

The write-up has a fixed order, and a section is omitted when the result contains no corresponding data, which keeps a simple burn-rate check from carrying empty tables.

| Heading | Appears when |
|---------|--------------|
| Impact Summary | Always |
| Financial Delta | The result has a `projected` state |
| Portfolio Overview | The result has `portfolio` |
| Earned Value Metrics | The result has `evm` |
| Key Observations | There's anything to say |
| Risks | There are warnings or flagged risks |
| Recommendation | Always |

Dollar amounts are rounded to whole dollars and percentages to one decimal place, and EVM indices that can't be computed print as "n/a".

Here is the swap from the Scenarios page as rendered, with an as-of date of 2026-06-01:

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
