---
description: Match invoices to bank debits and flag mismatches
allowed-tools: ["Read", "Write", "Bash", "mcp__ap-server__ledger_query", "mcp__ap-server__ledger_update", "mcp__ap-server__reconcile"]
argument-hint: "[--month YYYY-MM] [--vendor VENDOR_NAME]"
---

# /ap-reconcile

Cross-reference invoices against bank debit notifications to identify matched payments, outstanding invoices, and unexplained debits.

## Setup

1. Determine the date range:
   - If `--month` provided, use that month (e.g., 2026-02 → Feb 1-28)
   - Otherwise, use the current month
2. If `--vendor` provided, filter to only that vendor
3. Read the ledger to get all entries in the date range

## Reconciliation Logic

### Step 1: Separate Entry Types

From the ledger, separate:
- **Invoices**: type = "invoice" or "receipt"
- **Debits**: type = "debit" (Eurobank debit notifications)
- **Credits**: from the Revenue sheet (for completeness)

### Step 2: Match Invoices to Debits

For each invoice, attempt to find a matching debit:

**Exact match** (high confidence):
- Same vendor name AND same amount AND within 30 days

**Fuzzy match** (medium confidence):
- Similar vendor name (normalized, ignoring case and legal suffixes like ΟΕ, ΑΕ, Ltd) AND amount within 5% AND within 30 days

**Amount-only match** (low confidence):
- Same amount AND within 7 days AND no better match exists

### Step 3: Classify Results

Each invoice gets a reconciliation status:
- **MATCHED**: A corresponding debit was found. Record the debit's source_ts as the payment reference.
- **PARTIALLY_MATCHED**: A debit exists for a different amount (possible partial payment or FX difference). Flag for review.
- **OUTSTANDING**: No matching debit found. The invoice may be unpaid.
- **DUPLICATE**: Multiple debits match the same invoice. Flag for review.

Each debit gets a status:
- **MATCHED**: Corresponds to a known invoice.
- **UNMATCHED**: No invoice found. Could be a recurring charge, bank fee, or missing invoice.

### Step 4: Update Ledger

Add reconciliation columns to the Expenses sheet:
- **recon_status**: MATCHED, PARTIALLY_MATCHED, OUTSTANDING, DUPLICATE
- **recon_match_ts**: The source_ts of the matched counterpart
- **recon_date**: When reconciliation was performed
- **recon_notes**: Any relevant notes (e.g., "FX difference of €12.30")

## Report

Present a reconciliation summary:

```
Reconciliation for February 2026:

Matched:           8 invoices → 8 debits (€11,200.00)
Outstanding:       2 invoices unpaid (€3,500.00)
Unmatched debits:  3 debits with no invoice (€890.00)
Partially matched: 1 (amount differs by €45.00)

Outstanding invoices:
  Craig Kornblau #11-2257  €1,250.00  due 2026-02-28
  SaaS Vendor X            €2,250.00  due 2026-02-15

Unmatched debits:
  2026-02-12  Eurobank  €150.00  "ΤΕΛΗ ΛΟΓΑΡΙΑΣΜΟΥ" → likely Banking Fees
  2026-02-12  Eurobank  €340.00  "ΕΦΚΑ ΕΙΣΦΟΡΕΣ" → likely Payroll
  2026-02-12  Eurobank  €400.00  unknown recipient
```

## Edge Cases

- **Batch payments**: Multiple small invoices paid in one lump sum. Check if the debit amount equals the sum of multiple invoices from the same vendor.
- **FX transactions**: Invoice in GBP, debit in EUR. Flag with the exchange rate difference.
- **Recurring charges**: Debits that appear monthly with the same amount (e.g., rent, SaaS). Mark as "recurring" for easier future matching.
- **Credit notes**: Negative invoices that offset a previous charge. Match against credits in the Revenue sheet.
