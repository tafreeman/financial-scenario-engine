# Excel Import (Preview)

Use this to preview an `.xlsx` workbook before import. It returns the sheet names and the first rows of each sheet. Nothing is written to the database. Code: `server/import/excel/`.

## Endpoints

| Method | Path | Handler |
|--------|------|---------|
| `POST` | `/api/import/excel` | `handleExcelImportV1` |
| `POST` | `/api/import/excel/v2` | `handleExcelImportV2` (same code as V1 for now) |

Both routes require the `x-app-token` header (`requireAppToken`, `server/auth.ts`). The request is `multipart/form-data` with one field, `file`, that holds the `.xlsx` file:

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

`sheets` lists every sheet. `preview` covers only the first sheets and rows:

- Up to **10 sheets** (`MAX_PREVIEW_SHEETS`).
- Up to **20 rows per sheet** (`MAX_PREVIEW_ROWS`).

You get a `400` if there's no file or the file won't parse.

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

V2 is the same as V1 for now. `index.ts` re-exports `handleExcelImportV1` as the V2 handler. To change V2, add `v2/handler.ts` and point the export at it.

## How parsing works

- Parsing uses ExcelJS (the `exceljs` package in the root `package.json`). The upload stays in memory, so nothing touches disk.
- Each sheet is read with `eachRow`. Each row becomes an array of cell values. Empty cells become `""`.

## Limitations

- This is preview only. It doesn't map or save anything to `projects` or `staffing` yet.

## Tests

Playwright API tests are in `tests/e2e/excel/` (`v1.spec.ts`, `v2.spec.ts`). `fixtures.ts` builds the test workbook in memory.

```bash
npm run test:e2e
```

The Playwright config resets the e2e database (`npm run e2e:reset-db`), builds the client, and starts the server before the tests run.
