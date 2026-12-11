# Matching

`matching.ts` resolves loose names, like "Sr Dev" or "pm", to the real project or labor category name. Requests come from an LLM or a person typing, so names rarely match the database exactly. Without this step, "add a Sr Dev" would fail to find "Senior Developer". The executor uses it for projects and roles.

## Functions

Both are generic. You pass the items and a function that reads each item's name.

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

The rules run from strictest to loosest, so a better match always wins over a vaguer one.

It tries these in order and stops at the first hit. Case is ignored.

| Order | `quality` | Rule | `confidence` |
|-------|-----------|------|--------------|
| 1 | `exact` | Name equals the query | 1.0 |
| 2 | `substring` | Query is inside the name | 0.85 |
| 3 | `reverse_substring` | Name is inside the query | 0.7 |
| 4 | `abbreviation` | Query is a key in `abbrevMap` and the mapped name matches exactly | 0.8 |
| 5 | `keyword` | Query has 2+ words and all appear in the name | 0.6 |
| 6 | `partial` | Any one query word appears in the name | 0.4 |
| | `none` | Nothing matched; `item` is `null` | 0 |

Confidence follows the order of the rules, not a ranking: abbreviation (0.8) is tried after reverse substring (0.7). A `partial` hit is a guess. When it matters, check `quality`.

## `ROLE_ABBREVIATIONS`

Pass this as `abbrevMap`. Keys are lowercase.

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

The mapped name must equal a category name, ignoring case, or the abbreviation step finds nothing.

`executeScenario` adds a warning when a project or role resolves with confidence below 0.7. That means a `keyword` or `partial` match.
