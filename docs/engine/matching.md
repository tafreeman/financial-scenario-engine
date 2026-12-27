# Matching

`matching.ts` resolves informal names, like "Sr Dev" or "pm", to the canonical project or labor category name. Requests come from an LLM or from a person typing, so the names rarely match the database records exactly, and without this step "add a Sr Dev" would fail to find "Senior Developer". The engine uses it to find the rate-card category for each role you add. Roles you remove or re-rate follow the simpler substring rule in [Scenarios](./scenarios). Project names follow the stricter rule in [`resolveProject`](./executor), so that costs can't land on a look-alike project.

## Functions

Both functions are generic: you pass the items along with a function that extracts each item's name, so the matcher works for any named list.

```typescript
fuzzyMatch(query, items, getName, abbrevMap?)               // → item | null
fuzzyMatchWithConfidence(query, items, getName, abbrevMap?) // → { item, quality, confidence }
```

```typescript
import { fuzzyMatchWithConfidence, ROLE_ABBREVIATIONS } from "./engine/index.js";

fuzzyMatchWithConfidence("Sr Dev", categories, c => c.name, ROLE_ABBREVIATIONS);
// → { item: <Senior Developer category>, quality: "abbreviation", confidence: 0.8 }
```

## How it matches

The matcher tries these rules in order from strictest to loosest and stops at the first match, so a better match always wins over a vaguer one, and case is ignored.

| Order | `quality` | Rule | `confidence` |
|-------|-----------|------|--------------|
| 1 | `exact` | Name equals the query | 1.0 |
| 2 | `substring` | Query is inside the name | 0.85 |
| 3 | `reverse_substring` | Name is inside the query | 0.7 |
| 4 | `abbreviation` | Query is a key in `abbrevMap` and the mapped name matches exactly | 0.8 |
| 5 | `keyword` | Query has 2+ words and all appear in the name | 0.6 |
| 6 | `partial` | Any one query word appears in the name | 0.4 |
| | `none` | Nothing matched; `item` is `null` | 0 |

Confidence labels the rule that matched and is not a ranking by order: abbreviation (0.8) is tried after reverse substring (0.7) but scores higher. A `partial` hit is only a heuristic guess, so check `quality` whenever the choice matters.

## `ROLE_ABBREVIATIONS`

Pass this as `abbrevMap`; its keys are lowercase, and each key maps a common abbreviation to a full category name.

| Key | Maps to |
|-----|---------|
| `pm` | project manager |
| `ba` | business analyst |
| `qa` | qa engineer |
| `sr dev`, `sr developer`, `senior dev` | senior developer |
| `mid dev`, `mid developer` | mid-level developer |
| `jr dev`, `jr developer`, `junior dev` | junior developer |
| `architect` | lead architect |
| `scrum` | scrum master |

The mapped name must equal a category name, ignoring case, otherwise the abbreviation step finds nothing.

`resolveRole()` can add a warning when a role resolves with confidence below 0.7, which in practice means a `keyword` or `partial` match. `executeScenario` does not call it, so a scenario that adds staff on a loose role match gives no warning. Use the exact rate-card name when the choice matters.
