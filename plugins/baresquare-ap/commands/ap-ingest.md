---
description: Pull new expenses from #revolut Slack, classify, and update ledger
allowed-tools: ["Read", "Write", "Bash", "Task", "mcp__f00f914c-39ee-4cdd-b249-84c7d9b458b2__slack_read_channel", "mcp__f00f914c-39ee-4cdd-b249-84c7d9b458b2__slack_search_public_and_private", "mcp__ap-server__parse_expense", "mcp__ap-server__ledger_append", "mcp__ap-server__ledger_query"]
argument-hint: "[--since YYYY-MM-DD] [--dry-run]"
---

# /ap-ingest

Pull new messages from the #revolut Slack channel, classify each as expense/revenue/noise, extract structured data from expenses, and append to the Excel ledger.

## Setup

1. Read the ap-knowledge skill for classification rules and patterns.
2. Determine the ledger file path. Default: `expenses-ledger.xlsx` in the workspace folder. If the file does not exist, create it with the `ledger_init` tool.
3. Determine the "since" cutoff:
   - If `--since` argument provided, use that date.
   - Otherwise, query the ledger for the most recent entry's date and start from there.
   - If the ledger is empty, default to 30 days ago.

## Ingestion Loop

Read messages from #revolut channel (ID: C087U1KA2BH) in chronological order, starting from the cutoff timestamp.

For each message:

### Step 1: Classify Message Type

Use the classification decision tree from the ap-knowledge skill:
- INVOICE → process as expense
- BANK_DEBIT → process as expense
- BANK_CREDIT → log as revenue (for reconciliation)
- RECEIPT → process as expense
- NOISE → skip entirely, do not log

### Step 2: Extract Data

For expense messages, extract using the `parse_expense` MCP tool:
- **date**: Transaction date (ISO format)
- **vendor**: Who was paid or who issued the invoice
- **description**: Brief description of what the expense is for
- **amount**: Numeric amount
- **currency**: EUR, GBP, or USD
- **category**: One of: SaaS/Software, Office, Travel, Professional Services, Banking Fees, Payroll, Other
- **type**: invoice, debit, credit, receipt
- **source_ts**: Slack message timestamp (for dedup and linking back)

If the MCP tool cannot parse the message (ambiguous content), use the ap-knowledge skill references to classify manually.

### Step 3: Dedup Check

Before appending, check if this message was already processed:
- Query the ledger for any row with matching `source_ts`
- If found, skip (already ingested)

### Step 4: Append to Ledger

Use `ledger_append` to add the row to the Excel file. If `--dry-run` is specified, print the extracted data but do not write.

### Step 5: Handle Credits

For BANK_CREDIT messages, append to a separate "Revenue" sheet in the same workbook. Fields: date, sender, amount, currency, description, source_ts.

## Progress Reporting

After each message, print a one-line status:

```
[1/23] 2026-02-15 INVOICE Craig Kornblau €1,250.00 → Professional Services
[2/23] 2026-02-13 RECEIPT BARESQUARE ΜΟΝΟΠΡΟΣΩΠΗ → Other (needs review)
[3/23] 2026-02-12 NOISE "Planned Network Downtime" → skipped
[4/23] 2026-02-12 DEBIT Eurobank €3,450.00 → Payroll
```

## Summary

After processing all messages, report:

```
Ingestion complete:
  New expenses:  12
  Revenue:        1
  Noise skipped:  8
  Duplicates:     2
  Total amount:   €14,230.50

  By category:
    SaaS/Software:        €2,100.00 (3)
    Office:               €4,500.00 (2)
    Payroll:              €6,200.00 (4)
    Professional Services: €1,250.00 (1)
    Banking Fees:           €180.50 (2)
```

If any expenses were classified as "Other" or had low confidence, flag them for manual review:

```
Needs review:
  Row 15: RECEIPT "BARESQUARE ΜΟΝΟΠΡΟΣΩΠΗ 1.1.00.9351" €450.00 → Other (unclear vendor)
```

## Pagination

The #revolut channel may have many messages. Read in batches of 100, paginating with cursor until all messages since the cutoff are processed.

## Error Handling

| Error | Action |
|-------|--------|
| Slack channel not accessible | Report error, suggest checking permissions |
| Message has no parseable content | Log as NOISE with note "unparseable" |
| Amount extraction fails | Log with amount=0, flag for review |
| Ledger file locked | Retry once after 2s, then report error |
| MCP server not running | Fall back to manual extraction using ap-knowledge skill |
