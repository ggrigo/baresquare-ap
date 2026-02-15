---
name: ap-knowledge
description: >
  This skill should be used when the user asks to "classify an expense",
  "categorize a transaction", "what category is this", "parse an invoice",
  "identify this bank notification", or needs guidance on Baresquare expense
  categories, Eurobank notification formats, or Greek business document patterns.
version: 0.1.0
---

# Baresquare AP Knowledge

Domain knowledge for classifying and processing Baresquare expenses. Covers expense categories, message classification rules, and vendor identification patterns.

## Expense Categories

Baresquare uses seven categories for all expenses:

| Category | Description | Common Vendors |
|----------|-------------|----------------|
| SaaS/Software | Subscriptions, licenses, cloud services | AWS, Google, Slack, GitHub, Anthropic |
| Office | Rent, utilities, supplies, coworking | White Collar Factory, WeWork |
| Travel | Flights, hotels, transport, meals while traveling | Airlines, Booking.com, Uber |
| Professional Services | Legal, accounting, consulting, recruitment | Law firms, accountants |
| Banking Fees | Bank charges, FX fees, card fees | Revolut, Eurobank |
| Payroll | Salaries, EFKA contributions, gym subscriptions | EFKA, payroll providers |
| Other | Anything that does not fit the above | Miscellaneous |

Read `references/categories.md` for detailed classification rules with edge cases.

## Message Types in #revolut Channel

The #revolut Slack channel receives forwarded emails via Slackbot. Each message is one of:

| Type | Signal | Action |
|------|--------|--------|
| Invoice | Subject contains "invoice", "sent you an invoice", amount | Extract vendor, amount, date, due date |
| Bank Debit | "Χρέωση λογαριασμού" (Eurobank debit notification) | Extract amount, recipient, date |
| Bank Credit | "Πίστωση λογαριασμού" (Eurobank credit notification) | Extract amount, sender, date |
| Receipt | "e-παραστατικό", "receipt", "παραστατικό" | Extract vendor, amount, date |
| Noise | Promos, referral offers, marketing, network notices | Skip entirely |

Read `references/patterns.md` for regex patterns and extraction logic per message type.
Read `references/eurobank-formats.md` for Eurobank notification structure.

## Classification Decision Tree

```
Message from #revolut
  ├── Contains "invoice" or "sent you an invoice" → INVOICE
  ├── Contains "Χρέωση λογαριασμού" → BANK_DEBIT
  ├── Contains "Πίστωση λογαριασμού" → BANK_CREDIT
  ├── Contains "e-παραστατικό" or "παραστατικό" → RECEIPT
  ├── Contains "BARESQUARE ΜΟΝΟΠΡΟΣΩΠΗ" → RECEIPT (Greek tax receipt)
  ├── Contains "Gymnasium" or "συνδρομές" → PAYROLL (employee benefit)
  └── Otherwise → NOISE (skip)
```

After classifying the message type, assign an expense category based on the vendor/description using `references/categories.md`.

## Amount Extraction

Amounts may appear in multiple formats:

- EUR: `€1,234.56` or `1.234,56 €` or `EUR 1,234.56`
- GBP: `£1,234.56` or `GBP 1,234.56`
- USD: `$1,234.56` or `USD 1,234.56`
- Greek format: `1.234,56` (period as thousands separator, comma as decimal)

Always normalize to decimal number + ISO currency code (EUR, GBP, USD).

## Vendor Identification

Extract vendor name from:
1. Invoice sender name (e.g., "Craig Kornblau sent you an invoice")
2. Eurobank notification counterparty field
3. Receipt issuer (e.g., "ΖΑΧΟΣ Χ.-ΚΑΝΟΥΤΑΣ Ε.")
4. Known vendor mapping in `references/categories.md`

Greek business names: store the full legal name as-is. For display, use the trading name if recognizable.
