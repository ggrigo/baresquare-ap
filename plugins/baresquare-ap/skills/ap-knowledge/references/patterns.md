# Message Parsing Patterns

Regex patterns and extraction logic for each message type in the #revolut Slack channel.

## Invoice Messages

Subject pattern: `sent you an invoice` or `invoice` + number

Extraction:
```
Vendor: Text before "sent you an invoice" (e.g., "Craig Kornblau")
Invoice number: Pattern \((\d{1,2}-\d{4,6})\) or #\d+ or INV-\d+
Amount: Look for currency pattern in body
Due date: Look for "due" or "payment" + date pattern
```

## Eurobank Debit Notifications

Subject: `Ενημέρωση Eurobank: Χρέωση λογαριασμού`

Body structure (Greek):
```
Αγαπητέ πελάτη,
Σας ενημερώνουμε ότι πραγματοποιήθηκε χρέωση στον λογαριασμό σας
IBAN: GR...
Ποσό: [AMOUNT] EUR
Δικαιούχος: [RECIPIENT]
Αιτιολογία: [DESCRIPTION]
Ημερομηνία: [DATE]
```

Extraction:
```
Amount: Pattern after "Ποσό:" → decimal number + currency
Recipient: Text after "Δικαιούχος:"
Description: Text after "Αιτιολογία:"
Date: Pattern after "Ημερομηνία:" → dd/mm/yyyy
IBAN: Pattern after "IBAN:" (for reference)
```

## Eurobank Credit Notifications

Subject: `Ενημέρωση Eurobank: Πίστωση λογαριασμού`

Same body structure as debit, but:
- "Πίστωση" instead of "Χρέωση"
- "Αποστολέας" (Sender) instead of "Δικαιούχος" (Recipient)

These are incoming payments (revenue), not expenses. Log them for reconciliation but do not categorize as an expense.

## Greek Tax Receipts (e-παραστατικό)

Subject contains: `e-παραστατικό` or `Νέο e-παραστατικό`

Extraction:
```
Issuer: Business name (e.g., "ΖΑΧΟΣ Χ.-ΚΑΝΟΥΤΑΣ Ε.-ΔΡΑΓΩΓΙΑΣ Θ. ΟΕ")
Document type: τιμολόγιο (invoice), απόδειξη (receipt)
Amount: Currency pattern
Date: Date pattern
Tax ID (ΑΦΜ): 9-digit number
```

## BARESQUARE ΜΟΝΟΠΡΟΣΩΠΗ ΑΕ Documents

Subject contains: `BARESQUARE ΜΟΝΟΠΡΟΣΩΠΗ`

These are tax documents or receipts issued TO Baresquare. The subject often includes a version/serial number pattern like `1.1.00.9351`.

Extraction:
```
Document serial: Numeric pattern in subject
Issuer: Infer from context or body
Amount: Currency pattern in body
Date: Date pattern
```

## Noise Detection

Skip messages matching any of these patterns:
- "You refer, you get the reward" → Revolut referral promo
- "Magenta Moments" → Telco promo
- "Click to Pay" → Card feature notification
- "Planned Network Downtime" → Infrastructure notice
- "was unpublished" → Website status notification
- Marketing emails with promotional language
- Subject contains: "offer", "reward", "moments", "upgrade", "new feature"

## Date Parsing

Multiple date formats appear:
- Greek: dd/mm/yyyy (e.g., 12/02/2026)
- ISO: yyyy-mm-dd (e.g., 2026-02-12)
- Slack timestamp: Unix epoch (e.g., 1770898059)
- Written: "February 12, 2026" or "12 Φεβρουαρίου 2026"

Always normalize to ISO yyyy-mm-dd for storage.

## Amount Parsing

Priority order for amount extraction:
1. Explicit currency symbol: €, £, $
2. Currency code: EUR, GBP, USD
3. Greek format with comma decimal: 1.234,56
4. Standard format with dot decimal: 1,234.56

Default currency: EUR (most Baresquare expenses are in euros).
