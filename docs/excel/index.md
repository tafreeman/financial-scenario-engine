# Excel Import Module

This module accepts `.xlsx` workbook uploads and returns a preview of the project and staffing data they contain, without saving any of it. The implementation is located in `server/import/excel/`.

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| <span class="http-method http-post">POST</span> | `/api/import/excel` | Upload workbook, return sheet preview (V1) |
| <span class="http-method http-post">POST</span> | `/api/import/excel/v2` | Same as V1 (pending differentiation) |

## Request

```
POST /api/import/excel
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

**Limits:**
- Up to **10 sheets** previewed (`MAX_PREVIEW_SHEETS`)
- Up to **20 rows per sheet** (`MAX_PREVIEW_ROWS`)

## Module Structure

```
server/import/excel/
├── index.ts              Barrel: exports handlers + shared types
│                            handleExcelImportV1 is re-exported a second time
│                            as handleExcelImportV2 — no separate v2 file
├── shared/
│   ├── types.ts          ExcelImportPreviewResponse, ExcelPreview, ExcelPreviewRow
│   └── parseWorkbook.ts  Core ExcelJS parser (shared by V1 and V2)
└── v1/
    └── handler.ts        handleExcelImportV1
```

## Implementation Notes

- Uses **ExcelJS** (`exceljs` package) to parse workbooks from an in-memory buffer
- Nothing is written to disk, because the entire workbook is parsed from an in-memory buffer.
- There is no `v2/handler.ts`, because `index.ts` serves `POST /api/import/excel/v2` by re-exporting `handleExcelImportV1` as `handleExcelImportV2`, and the route exists only as a placeholder for a future full import.

## Current Limitations

::: warning Preview only
The import returns sheet names and row data for inspection, and it does **not** map or save any data to the SQLite database. Mapping the spreadsheet columns to the `projects` and `staffing` tables is planned but has not been implemented.
:::

Both routes require the `x-app-token` authentication header (see [API Reference](../api/index.md#authentication)), and a request without it is rejected before the file is read.

## Tests

The Playwright API tests are located in `tests/e2e/excel/`, and each file covers a different part of the module:

| File | Coverage |
|------|----------|
| `v1.spec.ts` | V1 happy path, no-file-uploaded error |
| `v2.spec.ts` | V2 happy path, no-file-uploaded error |
| `fixtures.ts` | `buildWorkbookBuffer()` helper |

::: code-group

```bash [All E2E tests]
npm run test:e2e
```

```bash [Excel tests only]
npx playwright test tests/e2e/excel/
```

:::
