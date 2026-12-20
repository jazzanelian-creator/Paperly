// Unit tests for discount code rules (lib/discounts.js) and money helpers (lib/validation.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { getCodeProblem, calculateDiscount } = require('../lib/discounts');
const { ronToBani } = require('../lib/validation');

const base = { code: 'TEST', type: 'percent', value: 10, starts_at: '2026-01-01', expires_at: '2026-12-31', max_uses: 5, used_count: 0, is_active: 1 };

test('valid code has no problem', () => {
  assert.equal(getCodeProblem(base, '2026-06-15'), null);
});

test('start and expiration dates are inclusive', () => {
  assert.equal(getCodeProblem(base, '2026-01-01'), null);
  assert.equal(getCodeProblem(base, '2026-12-31'), null);
});

test('unknown, inactive, not yet valid, expired and used up codes are rejected', () => {
  assert.match(getCodeProblem(undefined, '2026-06-15'), /does not exist/);
  assert.match(getCodeProblem({ ...base, is_active: 0 }, '2026-06-15'), /not active/);
  assert.match(getCodeProblem(base, '2025-12-31'), /not valid yet/);
  assert.match(getCodeProblem(base, '2027-01-01'), /expired/);
  assert.match(getCodeProblem({ ...base, used_count: 5 }, '2026-06-15'), /usage limit/);
});

test('unlimited codes (max_uses = null) never reach a usage limit', () => {
  assert.equal(getCodeProblem({ ...base, max_uses: null, used_count: 10000 }, '2026-06-15'), null);
});

test('percentage discount is rounded to whole bani', () => {
  assert.equal(calculateDiscount({ type: 'percent', value: 10 }, 4999), 500);
  assert.equal(calculateDiscount({ type: 'percent', value: 15 }, 1000), 150);
  assert.equal(calculateDiscount({ type: 'percent', value: 100 }, 1234), 1234);
});

test('fixed discount never exceeds the subtotal', () => {
  assert.equal(calculateDiscount({ type: 'fixed', value: 2000 }, 5000), 2000);
  assert.equal(calculateDiscount({ type: 'fixed', value: 2000 }, 1500), 1500);
});

test('RON to bani conversion avoids floating point errors', () => {
  assert.equal(ronToBani('19.99'), 1999);
  assert.equal(ronToBani('0.3'), 30);
  assert.equal(ronToBani(21.5), 2150);
  assert.equal(ronToBani('15'), 1500);
  assert.equal(ronToBani('1.999'), null);
  assert.equal(ronToBani('-3'), null);
  assert.equal(ronToBani('abc'), null);
});
