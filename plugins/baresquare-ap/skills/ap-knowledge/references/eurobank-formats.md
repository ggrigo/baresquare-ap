# Eurobank Notification Formats

Reference for parsing Eurobank email notifications forwarded to the #revolut Slack channel.

## Debit Notification (Χρέωση)

Full subject line: `Ενημέρωση Eurobank: Χρέωση λογαριασμού`

This means money left the Baresquare account. Always an expense.

### Body Template

```
Αγαπητέ πελάτη,

Σας ενημερώνουμε ότι πραγματοποιήθηκε χρέωση στον λογαριασμό σας.

Στοιχεία συναλλαγής:
Λογαριασμός: [IBAN]
Ποσό: [AMOUNT] [CURRENCY]
Δικαιούχος: [RECIPIENT_NAME]
Αιτιολογία: [DESCRIPTION]
Ημερομηνία αξίας: [VALUE_DATE]
Ημερομηνία συναλλαγής: [TRANSACTION_DATE]

Αριθμός αναφοράς: [REFERENCE_NUMBER]
```

### Field Mapping

| Greek Field | English | Use |
|-------------|---------|-----|
| Λογαριασμός | Account | Source IBAN (Baresquare's account) |
| Ποσό | Amount | Transaction amount |
| Δικαιούχος | Beneficiary | Vendor/recipient name |
| Αιτιολογία | Description | Payment purpose/reference |
| Ημερομηνία αξίας | Value Date | When the amount is effective |
| Ημερομηνία συναλλαγής | Transaction Date | When the transaction was initiated |
| Αριθμός αναφοράς | Reference Number | Bank's internal reference |

### Category Assignment from Debit Notifications

The "Δικαιούχος" (beneficiary) field is the primary indicator for categorization:
- EFKA or social security entity → Payroll
- Known SaaS vendor → SaaS/Software
- Known office vendor → Office
- Unknown → Check "Αιτιολογία" for keywords, then fallback to Other

## Credit Notification (Πίστωση)

Full subject line: `Ενημέρωση Eurobank: Πίστωση λογαριασμού`

This means money entered the Baresquare account. This is revenue, not an expense.

### Body Template

Same structure as debit but:
- "πίστωση" instead of "χρέωση"
- "Αποστολέας" (Sender) instead of "Δικαιούχος" (Beneficiary)

### Handling

Log credit notifications for reconciliation purposes:
- Record the sender, amount, date
- Match against outstanding invoices Baresquare has issued
- Flag as REVENUE, not EXPENSE

## Multiple Debits in Quick Succession

Eurobank sometimes sends multiple debit notifications within seconds (as seen in the channel: 8 debits on Feb 12). These are typically batch payments (e.g., monthly payroll, supplier batch, tax payments).

When multiple debits arrive within a 5-minute window:
1. Process each individually
2. Flag the batch in the ledger with a "batch" marker
3. Note the total batch amount for reconciliation

## IBAN Reference

Baresquare's Eurobank IBAN prefix: `GR`
Use the last 4 digits of the IBAN to identify which Baresquare account is involved if multiple accounts exist.
