// Price history logic for discounts.
// Rule (professor's requirement, based on the EU "Omnibus" directive): when a product is shown
// as discounted, the "previous price" must be the LOWEST price the product had during the
// 30 days before the current (reduced) price started.

const DAY_MS = 24 * 60 * 60 * 1000;

/** Converts an SQLite UTC date string ('YYYY-MM-DD HH:MM:SS') to milliseconds. */
function parseDbDate(text) {
  return new Date(text.replace(' ', 'T') + 'Z').getTime();
}

/**
 * Returns the lowest price (in bani) that was active during the 30 days before the current price
 * started, or null when there is no earlier price.
 * @param {Array<{price_bani:number, changed_at:string}>} history - sorted from oldest to newest;
 *        the last element is the current price.
 */
function lowestPriceBeforeCurrent(history) {
  if (history.length < 2) return null;

  const currentStart = parseDbDate(history[history.length - 1].changed_at);
  const windowStart = currentStart - 30 * DAY_MS;
  let lowest = null;

  // Each older price was active from its own changed_at until the next row's changed_at.
  // It counts if that active period overlaps the 30-day window.
  for (let i = 0; i < history.length - 1; i++) {
    const activeUntil = parseDbDate(history[i + 1].changed_at);
    if (activeUntil > windowStart) {
      if (lowest === null || history[i].price_bani < lowest) {
        lowest = history[i].price_bani;
      }
    }
  }
  return lowest;
}

/**
 * Decides whether a product is discounted.
 * Returns { previous_price_bani, discount_percent } or nulls when there is no real discount.
 */
function getDiscountInfo(currentPrice, history) {
  const lowest = lowestPriceBeforeCurrent(history);
  if (lowest === null || currentPrice >= lowest) {
    return { previous_price_bani: null, discount_percent: null };
  }
  const percent = Math.round(((lowest - currentPrice) / lowest) * 100);
  return { previous_price_bani: lowest, discount_percent: percent };
}

module.exports = { lowestPriceBeforeCurrent, getDiscountInfo, parseDbDate };
