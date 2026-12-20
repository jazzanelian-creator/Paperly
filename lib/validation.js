// Small reusable validation helpers used by the routes (server-side validation).

/** Returns the trimmed string, or null if the value is not a string within the length limits. */
function cleanText(value, minLength, maxLength) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text.length < minLength || text.length > maxLength) return null;
  return text;
}

/** True if the value is an integer between min and max (inclusive). */
function isIntegerInRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

/** Converts a value such as "12", "3" or 12 to an integer, or returns null. */
function toInteger(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

/**
 * Converts a RON amount ("12.99", 12.99, "12") to integer bani (1299).
 * Returns null for invalid values or more than two decimals.
 */
function ronToBani(value) {
  const text = typeof value === 'number' ? String(value) : (typeof value === 'string' ? value.trim() : '');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [lei, bani = ''] = text.split('.');
  return Number(lei) * 100 + Number(bani.padEnd(2, '0'));
}

function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Romanian-style phone numbers: 10 to 15 digits, optional leading +, spaces allowed. */
function isValidPhone(phone) {
  return typeof phone === 'string' && /^\+?[0-9 ]{10,18}$/.test(phone.trim())
    && phone.replace(/\D/g, '').length >= 10 && phone.replace(/\D/g, '').length <= 15;
}

/** True for a real calendar date in the format YYYY-MM-DD. */
function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Image paths must point to our own files (no external URLs, no "javascript:" etc.). */
function isValidImagePath(value) {
  return typeof value === 'string' && value.length <= 300
    && /^\/(images\/products|uploads)\/[A-Za-z0-9._-]+\.(svg|png|jpe?g|webp)$/.test(value);
}

module.exports = { cleanText, isIntegerInRange, toInteger, ronToBani, isValidEmail, isValidPhone, isValidDate, isValidImagePath };
