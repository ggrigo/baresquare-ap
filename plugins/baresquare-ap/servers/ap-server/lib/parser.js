/**
 * Expense message parser.
 * Extracts structured data from raw Slack messages forwarded from email.
 */

const NOISE_PATTERNS = [
  /you refer.*reward/i,
  /magenta moments/i,
  /click to pay/i,
  /planned network downtime/i,
  /was unpublished/i,
  /\boffer\b.*\breward\b/i,
  /upgrade your/i,
  /new feature/i,
  /moments/i,
];

const CATEGORY_VENDORS = {
  "SaaS/Software": [
    /aws/i, /amazon web services/i, /google cloud/i, /google workspace/i,
    /slack/i, /github/i, /anthropic/i, /vercel/i, /netlify/i, /heroku/i,
    /figma/i, /miro/i, /hubspot/i, /salesforce/i, /notion/i, /zoom/i,
    /microsoft 365/i, /openai/i, /stripe/i, /datadog/i, /sentry/i,
  ],
  Office: [
    /white collar factory/i, /wework/i, /cosmote/i, /vodafone/i,
    /δεδδηε/i, /dei /i, /rent/i, /lease/i,
  ],
  Travel: [
    /aegean/i, /ryanair/i, /booking\.com/i, /airbnb/i, /uber/i,
    /bolt/i, /beat/i, /trainline/i, /trainose/i, /british airways/i,
    /hotel/i, /airlines/i,
  ],
  "Professional Services": [
    /law firm/i, /δικηγόρ/i, /λογιστ/i, /consulting/i, /advisory/i,
    /pwc/i, /deloitte/i, /grant thornton/i, /kpmg/i, /ey /i,
    /recruitment/i,
  ],
  "Banking Fees": [
    /τέλη λογαριασμού/i, /bank fee/i, /commission/i, /fx fee/i,
    /wire transfer/i, /card fee/i, /revolut fee/i,
  ],
  Payroll: [
    /efka/i, /εφκα/i, /salary/i, /payroll/i, /gymnasium/i,
    /συνδρομ/i, /μισθοδοσ/i, /insurance/i,
  ],
};

/**
 * Parse amount from text, handling multiple formats.
 * @param {string} text
 * @returns {{ amount: number, currency: string } | null}
 */
function parseAmount(text) {
  // Try explicit currency patterns
  const patterns = [
    { regex: /€\s*([\d.,]+)/,               currency: "EUR" },
    { regex: /([\d.,]+)\s*€/,               currency: "EUR" },
    { regex: /EUR\s*([\d.,]+)/i,            currency: "EUR" },
    { regex: /£\s*([\d.,]+)/,               currency: "GBP" },
    { regex: /([\d.,]+)\s*£/,               currency: "GBP" },
    { regex: /GBP\s*([\d.,]+)/i,            currency: "GBP" },
    { regex: /\$\s*([\d.,]+)/,              currency: "USD" },
    { regex: /USD\s*([\d.,]+)/i,            currency: "USD" },
    { regex: /Ποσό:\s*([\d.,]+)\s*(EUR|GBP|USD)/i, currency: null },
  ];

  for (const { regex, currency } of patterns) {
    const match = text.match(regex);
    if (match) {
      let numStr = match[1];
      const cur = currency || match[2]?.toUpperCase() || "EUR";

      // Determine format: Greek (1.234,56) vs standard (1,234.56)
      const hasCommaDec = /\d\.\d{3},\d{2}/.test(numStr);
      if (hasCommaDec) {
        numStr = numStr.replace(/\./g, "").replace(",", ".");
      } else {
        numStr = numStr.replace(/,/g, "");
      }

      const amount = parseFloat(numStr);
      if (!isNaN(amount) && amount > 0) {
        return { amount, currency: cur };
      }
    }
  }

  return null;
}

/**
 * Parse date from text.
 * @param {string} text
 * @returns {string | null} ISO date string
 */
function parseDate(text) {
  // dd/mm/yyyy (Greek/European)
  const euMatch = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (euMatch) {
    const [, day, month, year] = euMatch;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  // yyyy-mm-dd (ISO)
  const isoMatch = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return isoMatch[0];
  }

  return null;
}

/**
 * Guess the expense category based on vendor name and description.
 * @param {string} vendor
 * @param {string} description
 * @returns {string}
 */
function guessCategory(vendor, description) {
  const combined = `${vendor} ${description}`;

  for (const [category, patterns] of Object.entries(CATEGORY_VENDORS)) {
    for (const pattern of patterns) {
      if (pattern.test(combined)) {
        return category;
      }
    }
  }

  return "Other";
}

/**
 * Main parse function.
 * @param {string} text - Raw message text
 * @param {string} [filesText] - Text from attached files
 * @returns {object} Parsed expense data
 */
export function parseExpense(text, filesText) {
  const combined = `${text} ${filesText || ""}`;

  // Check for noise first
  for (const pattern of NOISE_PATTERNS) {
    if (pattern.test(combined)) {
      return { type: "noise", skip: true, reason: "Matched noise pattern" };
    }
  }

  // Classify message type
  let type = "unknown";
  let vendor = "";
  let description = "";

  if (/sent you an invoice/i.test(combined)) {
    type = "invoice";
    const vendorMatch = combined.match(/^(.+?)\s+sent you an invoice/i);
    vendor = vendorMatch ? vendorMatch[1].trim() : "";
    const invMatch = combined.match(/\((\d{1,2}-\d{4,6})\)/);
    description = invMatch ? `Invoice ${invMatch[1]}` : "Invoice";
  } else if (/Χρέωση λογαριασμού/i.test(combined)) {
    type = "debit";
    const recipientMatch = combined.match(/Δικαιούχος:\s*(.+?)(?:\n|$)/);
    vendor = recipientMatch ? recipientMatch[1].trim() : "Eurobank Debit";
    const descMatch = combined.match(/Αιτιολογία:\s*(.+?)(?:\n|$)/);
    description = descMatch ? descMatch[1].trim() : "Bank debit";
  } else if (/Πίστωση λογαριασμού/i.test(combined)) {
    type = "credit";
    const senderMatch = combined.match(/Αποστολέας:\s*(.+?)(?:\n|$)/);
    vendor = senderMatch ? senderMatch[1].trim() : "Eurobank Credit";
    description = "Incoming payment";
  } else if (/e-παραστατικό|παραστατικό|Νέο e-παραστατικό/i.test(combined)) {
    type = "receipt";
    // Try to extract issuer from the subject
    const issuerMatch = combined.match(
      /(?:από|from)\s+(.+?)(?:\n|$)/i
    );
    vendor = issuerMatch ? issuerMatch[1].trim() : "";
    description = "Greek tax receipt";
  } else if (/BARESQUARE ΜΟΝΟΠΡΟΣΩΠΗ/i.test(combined)) {
    type = "receipt";
    vendor = "Baresquare related";
    const serialMatch = combined.match(/(\d+\.\d+\.\d+\.\d+)/);
    description = serialMatch
      ? `Tax document ${serialMatch[1]}`
      : "Tax document";
  } else if (/gymnasium|συνδρομές.*εργαζόμενους/i.test(combined)) {
    type = "receipt";
    vendor = "Gymnasium";
    description = "Employee gym subscriptions";
  } else {
    // Could still be an expense-related message
    // Check if there is an amount
    const amountResult = parseAmount(combined);
    if (amountResult) {
      type = "unknown_expense";
      description = combined.substring(0, 100).trim();
    } else {
      return { type: "noise", skip: true, reason: "No expense signals detected" };
    }
  }

  // Extract amount and date
  const amountResult = parseAmount(combined);
  const date = parseDate(combined);

  // Guess category
  const category = type === "credit" ? null : guessCategory(vendor, description);

  return {
    type,
    vendor,
    description,
    amount: amountResult?.amount || 0,
    currency: amountResult?.currency || "EUR",
    date: date || null,
    category,
    skip: false,
    confidence: amountResult && date && vendor ? "high" : amountResult ? "medium" : "low",
  };
}
