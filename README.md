# Baresquare AP

Accounts Payable automation plugin for Claude Cowork.

## Install

Add the marketplace in Claude Cowork:

```
/plugin marketplace add ggrigo/baresquare-ap
```

Then install the plugin:

```
/plugin install baresquare-ap@ggrigo-baresquare-ap
```

## What It Does

Pulls expense data from a Slack channel (#revolut), classifies transactions (invoices, bank debits/credits, receipts, noise), manages an Excel ledger, reconciles invoices against payments, and generates spending reports.

## Commands

- `/ap-ingest` — Pull and classify new expenses from Slack
- `/ap-reconcile` — Match invoices to bank debits
- `/ap-report` — Generate spending summaries

## Requirements

- Node.js 18+
- Slack MCP connector (for reading the expense channel)

## Author

Georgios Grigoriadis — [Baresquare](https://baresquare.com)