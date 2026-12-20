// A8 - Discount code rules. All checks run on the server; the browser only sends the code text.

/** Today's date as 'YYYY-MM-DD' (UTC). */
function today() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Checks whether a discount code row can be used today.
 * Returns an error message, or null when the code is valid.
 */
function getCodeProblem(code, currentDay = today()) {
  if (!code) return 'This discount code does not exist.';
  if (!code.is_active) return 'This discount code is not active.';
  if (currentDay < code.starts_at) return 'This discount code is not valid yet.';
  if (currentDay > code.expires_at) return 'This discount code has expired.';
  if (code.max_uses !== null && code.used_count >= code.max_uses) return 'This discount code has reached its usage limit.';
  return null;
}

/**
 * Calculates the discount amount in bani for a subtotal.
 * percent: subtotal * value / 100 (rounded); fixed: value, but never more than the subtotal.
 */
function calculateDiscount(code, subtotalBani) {
  if (code.type === 'percent') {
    return Math.min(subtotalBani, Math.round((subtotalBani * code.value) / 100));
  }
  return Math.min(subtotalBani, code.value);
}

module.exports = { getCodeProblem, calculateDiscount, today };
