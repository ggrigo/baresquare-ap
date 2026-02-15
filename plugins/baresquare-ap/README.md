# Baresquare AP v0.1.0

Accounts Payable automation for Baresquare. Pulls expense data from the #revolut Slack channel, classifies and categorizes transactions, reconciles invoices against bank debits, and generates spending reports.

## Components

### Commands

| Command | Description |
|---------|-------------|
| `/ap-ingest` | Pull new messages from #revolut, classify as expense/revenue/noise, extract data, update ledger |
| `/ap-reconcile` | Match invoices to bank debits, flag mismatches and outstanding items |
| `/ap-report` | Generate spending summary by period (monthly, quarterly, annual) |

### Skills

| Skill | Description |
|-------|-------------|
| ap-knowledge | Expense classification rules, Eurobank notification formats, Greek business document patterns, vendor categorization |

### MCP Server

**baresquare-ap** (Node.js, stdio)

| Tool | Description |
|------|-------------|
| `parse_expense` | Extract vendor, amount, date, type, category from raw Slack message text |
| `ledger_init` | Create a new Excel ledger with Expenses and Revenue sheets |
| `ledger_append` | Add a row to the ledger |
| `ledger_query` | Query rows with date, vendor, category filters |
| `ledger_update` | Update reconciliation status and other fields on existing rows |
| `reconcile` | Cross-reference invoices against debits for a date range |
| `process_document` | Full pipeline: PDF text extraction, OCR, image preparation for vision |
| `extract_pdf` | Extract text from a PDF file |
| `ocr_image` | Run OCR (English + Greek) on an image |
| `prepare_for_vision` | Optimize an image for Claude vision analysis |

## Setup

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `AP_LEDGER_PATH` | No | Path to the Excel ledger file (default: `expenses-ledger.xlsx` in workspace) |

### Dependencies

The MCP server requires Node.js 18+. Dependencies are installed automatically on first run:

```
npm install
```

Key packages: exceljs (Excel), pdf-parse (PDF text), tesseract.js (OCR), sharp (image processing).

## Expense Categories

- SaaS/Software
- Office
- Travel
- Professional Services
- Banking Fees
- Payroll
- Other

## Data Flow

```
#revolut Slack channel (forwarded emails)
    ↓
/ap-ingest → parse messages → classify → extract data
    ↓
expenses-ledger.xlsx (Expenses + Revenue sheets)
    ↓
/ap-reconcile → match invoices ↔ debits → flag mismatches
    ↓
/ap-report → spending summary (xlsx, md, or slack)
```

## Document Processing Pipeline

For messages with file attachments (PDF invoices, scanned receipts):

1. MCP server downloads and identifies the file type
2. **PDFs**: text extraction via pdf-parse. If scanned (low text yield), flagged for vision.
3. **Images**: OCR via tesseract.js (English + Greek), then optimized for Claude vision.
4. Claude's native vision reads invoice layouts, tables, line items.
5. Extracted data feeds into the standard classification and ledger pipeline.

## Changelog

### 0.1.0

- Initial release
- Ingest from #revolut Slack channel
- Seven expense categories
- Eurobank debit/credit notification parsing
- Greek tax receipt (e-παραστατικό) support
- Invoice and receipt classification
- Excel ledger with Expenses and Revenue sheets
- Reconciliation engine (exact, fuzzy, batch matching)
- Spending reports (xlsx, md, slack formats)
- PDF text extraction
- OCR for scanned documents (English + Greek)
- Image optimization for Claude vision analysis
