/**
 * Reconciliation engine.
 * Matches invoices/receipts against bank debits.
 */

/**
 * Normalize a vendor name for fuzzy matching.
 * Strips legal suffixes and normalizes whitespace/case.
 */
function normalizeVendor(name) {
  if (!name) return "";
  return name
    .toLowerCase()
    .replace(/\b(ltd|limited|inc|corp|llc|ae|οε|ατε|μονοπρόσωπη|ανώνυμη|εταιρία|εταιρεία)\b/gi, "")
    .replace(/[^\w\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Check if two dates are within N days of each other.
 */
function withinDays(dateA, dateB, days) {
  if (!dateA || !dateB) return false;
  const a = new Date(dateA);
  const b = new Date(dateB);
  const diffMs = Math.abs(a - b);
  return diffMs <= days * 24 * 60 * 60 * 1000;
}

/**
 * Reconcile expense rows.
 * @param {Array} rows - All expense rows for the period
 * @returns {object} Reconciliation results
 */
export function reconcile(rows) {
  const invoices = rows.filter(
    (r) => r.type === "invoice" || r.type === "receipt"
  );
  const debits = rows.filter((r) => r.type === "debit");

  const matched = [];
  const outstanding = [];
  const partiallyMatched = [];
  const unmatchedDebits = [...debits];

  for (const inv of invoices) {
    let bestMatch = null;
    let bestConfidence = null;
    let bestIndex = -1;

    for (let i = 0; i < unmatchedDebits.length; i++) {
      const deb = unmatchedDebits[i];

      const vendorA = normalizeVendor(inv.vendor);
      const vendorB = normalizeVendor(deb.vendor);
      const sameVendor = vendorA && vendorB && vendorA === vendorB;
      const sameAmount = inv.amount && deb.amount && Math.abs(inv.amount - deb.amount) < 0.01;
      const closeAmount =
        inv.amount &&
        deb.amount &&
        Math.abs(inv.amount - deb.amount) / Math.max(inv.amount, deb.amount) < 0.05;

      // Exact match: same vendor + same amount + within 30 days
      if (sameVendor && sameAmount && withinDays(inv.date, deb.date, 30)) {
        bestMatch = deb;
        bestConfidence = "high";
        bestIndex = i;
        break;
      }

      // Fuzzy match: same vendor + close amount + within 30 days
      if (sameVendor && closeAmount && withinDays(inv.date, deb.date, 30)) {
        if (!bestMatch || bestConfidence !== "high") {
          bestMatch = deb;
          bestConfidence = "medium";
          bestIndex = i;
        }
      }

      // Amount-only match: same amount + within 7 days
      if (sameAmount && withinDays(inv.date, deb.date, 7)) {
        if (!bestMatch) {
          bestMatch = deb;
          bestConfidence = "low";
          bestIndex = i;
        }
      }
    }

    if (bestMatch) {
      if (bestConfidence === "high" || bestConfidence === "low") {
        matched.push({
          invoice: inv,
          debit: bestMatch,
          confidence: bestConfidence,
        });
      } else {
        const diff = Math.abs(inv.amount - bestMatch.amount);
        partiallyMatched.push({
          invoice: inv,
          debit: bestMatch,
          difference: diff,
          confidence: bestConfidence,
        });
      }
      unmatchedDebits.splice(bestIndex, 1);
    } else {
      outstanding.push(inv);
    }
  }

  // Check for batch payments: a single debit matching sum of multiple invoices
  if (outstanding.length > 0 && unmatchedDebits.length > 0) {
    for (let di = unmatchedDebits.length - 1; di >= 0; di--) {
      const deb = unmatchedDebits[di];
      const vendorInvoices = outstanding.filter(
        (inv) =>
          normalizeVendor(inv.vendor) === normalizeVendor(deb.vendor) &&
          withinDays(inv.date, deb.date, 30)
      );

      if (vendorInvoices.length > 1) {
        const sum = vendorInvoices.reduce((s, inv) => s + (inv.amount || 0), 0);
        if (Math.abs(sum - deb.amount) < 0.01) {
          matched.push({
            invoice: vendorInvoices,
            debit: deb,
            confidence: "batch",
            note: `Batch payment: ${vendorInvoices.length} invoices totaling ${sum}`,
          });
          for (const inv of vendorInvoices) {
            const idx = outstanding.indexOf(inv);
            if (idx >= 0) outstanding.splice(idx, 1);
          }
          unmatchedDebits.splice(di, 1);
        }
      }
    }
  }

  return {
    summary: {
      matched_count: matched.length,
      matched_amount: matched.reduce(
        (s, m) => s + (Array.isArray(m.invoice) ? m.debit.amount : m.invoice.amount || 0),
        0
      ),
      outstanding_count: outstanding.length,
      outstanding_amount: outstanding.reduce((s, inv) => s + (inv.amount || 0), 0),
      unmatched_debit_count: unmatchedDebits.length,
      unmatched_debit_amount: unmatchedDebits.reduce(
        (s, d) => s + (d.amount || 0),
        0
      ),
      partially_matched_count: partiallyMatched.length,
    },
    matched,
    outstanding,
    unmatched_debits: unmatchedDebits,
    partially_matched: partiallyMatched,
  };
}
