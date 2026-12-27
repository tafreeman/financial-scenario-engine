# Excel Import (Preview)

Use this endpoint to check what an `.xlsx` workbook contains before you attempt to import it. It returns the sheet names along with the first rows of each sheet, and because nothing is ever written to the database, a preview cannot change your data. The code lives in `server/import/excel/`.

## Endpoints

| Method | Path | Handler |
|--------|------|---------|
| `POST` | `/api/import/excel` | `handleExcelImportV1` |
| `POST` | `/api/import/excel/v2` | `handleExcelImportV2` (same code as V1 for now) |

Both routes require the `x-app-token` authentication header (`requireAppToken`, `server/auth.ts`), and without it the server rejects the upload before it reads the file. The request is a multipart upload (`multipart/form-data`) with a single field named `file`, which holds the `.xlsx` workbook:

```
POST /api/import/excel
x-app-token: <token>
Content-Type: multipart/form-data

file: <binary .xlsx>
```

## Response

```json
{
  "sheets": ["Staffing", "Budget", "Rates"],
  "preview": {
    "Staffing": [
      ["project", "role", "person", "hours_per_week"],
      ["Alpha", "Senior Developer", "Person 1", 40]
    ],
    "Budget": [
      ["project", "budget", "spent_to_date"],
      ["Alpha", 500000, 180000]
    ]
  }
}
```

`sheets` lists every sheet in the file, while `preview` covers only the first sheets and the first rows of each, within these limits:

- Up to **10 sheets** (`MAX_PREVIEW_SHEETS`).
- Up to **20 rows per sheet** (`MAX_PREVIEW_ROWS`).

The server answers with a `400` status if the request contains no file or if the file cannot be parsed as a workbook.

## Module layout

```
server/import/excel/
├── index.ts              # Exports the handlers and types
├── shared/
│   ├── types.ts          # Response types
│   └── parseWorkbook.ts  # ExcelJS parser (used by V1 and V2)
└── v1/
    └── handler.ts        # Checks the upload, calls parseWorkbook
```

`V1` and `V2` are the two route versions, and V2 is identical to V1 for now because `index.ts` re-exports `handleExcelImportV1` as the V2 handler. To give V2 its own behavior, add `v2/handler.ts` and point that export at the new handler instead.

## How parsing works

- Parsing uses ExcelJS, the `exceljs` package listed in the root `package.json`, and the upload stays entirely in memory, so the file is never written to disk at any point.
- Each sheet is read with `eachRow`, and each row becomes an array of cell values in column order. Only values that are `null` or `undefined` come back as an empty string (`""`).

## Limitations

- This feature is preview only, and the code doesn't map or save anything to the `projects` or `staffing` tables yet. A preview therefore shows what is in the file, but gives no indication of where the data would eventually go.

## Tests

The Playwright API tests are located in `tests/e2e/excel/` (`v1.spec.ts` and `v2.spec.ts`), and `fixtures.ts` builds the test workbook in memory so no sample file is needed.

```bash
npm run test:e2e
```

Before it runs the tests, the Playwright configuration resets the end-to-end database (`npm run e2e:reset-db`), builds the client, and starts the server. The reset gives the server an empty database to seed, which means every test run begins from known, reproducible data.
