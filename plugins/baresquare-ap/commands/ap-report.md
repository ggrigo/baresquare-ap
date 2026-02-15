---
description: Generate spending summary report from the expense ledger
allowed-tools: ["Read", "Write", "Bash", "mcp__ap-server__ledger_query"]
argument-hint: "[--period YYYY-MM | YYYY-Q1 | YYYY] [--format xlsx | md | slack]"
---

# /ap-report

Generate a spending summary from the expense ledger for a given period. Output as Excel, Markdown, or Slack message.

## Setup

1. Determine the period:
   - `--period 2026-02` → single month
   - `--period 2026-Q1` → quarter (Jan-Mar)
   - `--period 2026` → full year
   - No argument → current month
2. Determine output format:
   - `--format xlsx` → new Excel workbook with charts (default)
   - `--format md` → Markdown file
   - `--format slack` → formatted message ready to post

## Data Gathering

Query the ledger for all expenses in the period. Aggregate by:
- **Category**: total per category, count of transactions
- **Vendor**: total per vendor, sorted descending
- **Month**: monthly trend (for quarterly/annual reports)
- **Currency**: totals per currency, with EUR equivalent

## Report Sections

### 1. Executive Summary

One paragraph: total spend, comparison to previous period (if data exists), top category, largest single expense.

### 2. Spending by Category

| Category | Amount (EUR) | % of Total | Count | vs Prior Period |
|----------|-------------|------------|-------|-----------------|
| SaaS/Software | €4,200 | 28% | 6 | +12% |
| Payroll | €6,800 | 45% | 4 | 0% |
| ... | ... | ... | ... | ... |
| **Total** | **€15,000** | **100%** | **23** | **+5%** |

### 3. Top 10 Vendors

| Vendor | Amount | Category | Count |
|--------|--------|----------|-------|
| EFKA | €4,500 | Payroll | 2 |
| AWS | €1,800 | SaaS/Software | 1 |
| ... | ... | ... | ... |

### 4. Monthly Trend (for multi-month reports)

| Month | Total | SaaS | Office | Travel | Prof. Services | Banking | Payroll | Other |
|-------|-------|------|--------|--------|----------------|---------|---------|-------|
| Jan 2026 | €14,200 | ... | ... | ... | ... | ... | ... | ... |
| Feb 2026 | €15,000 | ... | ... | ... | ... | ... | ... | ... |

### 5. Items Needing Review

List any expenses flagged during ingestion or reconciliation:
- Category = "Other" (needs manual classification)
- recon_status = "OUTSTANDING" (unpaid invoices)
- recon_status = "UNMATCHED" (debits without invoices)

### 6. Reconciliation Status

Summary of payment status:
- X invoices fully matched to payments
- Y invoices outstanding
- Z debits unmatched

## Output Formats

### Excel (default)

Create a new workbook with:
- **Summary** sheet: executive summary + category breakdown
- **Details** sheet: all expense rows for the period
- **Charts** sheet: pie chart by category, bar chart by month (if multi-month)
- **Review** sheet: flagged items

Save to workspace folder as `ap-report-{period}.xlsx`.

### Markdown

Write a `.md` file with all sections formatted as Markdown tables.
Save to workspace folder as `ap-report-{period}.md`.

### Slack

Format the executive summary + category table as a Slack message. Offer to post to a channel the user specifies. Keep it concise: summary paragraph + category table + items needing attention count.

## Comparison Logic

To calculate "vs Prior Period":
- For monthly reports: compare to the same month last year, or the previous month
- For quarterly reports: compare to the previous quarter
- For annual reports: compare to the previous year
- If no prior data exists, show "N/A"
