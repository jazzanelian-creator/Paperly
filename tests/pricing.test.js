// Unit tests for the 30-day lowest price rule (lib/pricing.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { lowestPriceBeforeCurrent, getDiscountInfo } = require('../lib/pricing');

function daysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 19).replace('T', ' ');
}

test('no discount when the product has only one price', () => {
  const history = [{ price_bani: 2000, changed_at: daysAgo(50) }];
  assert.equal(lowestPriceBeforeCurrent(history), null);
  assert.deepEqual(getDiscountInfo(2000, history), { previous_price_bani: null, discount_percent: null });
});

test('simple price reduction shows the previous price and the percentage', () => {
  const history = [{ price_bani: 2499, changed_at: daysAgo(90) }, { price_bani: 1999, changed_at: daysAgo(5) }];
  assert.deepEqual(getDiscountInfo(1999, history), { previous_price_bani: 2499, discount_percent: 20 });
});

test('previous price is the LOWEST price of the 30 days before the reduction', () => {
  const history = [
    { price_bani: 6499, changed_at: daysAgo(90) }, // active until 20 days ago -> inside the window
    { price_bani: 5499, changed_at: daysAgo(20) },
    { price_bani: 5999, changed_at: daysAgo(12) },
    { price_bani: 4499, changed_at: daysAgo(3) },  // current price
  ];
  assert.equal(lowestPriceBeforeCurrent(history), 5499);
  assert.deepEqual(getDiscountInfo(4499, history), { previous_price_bani: 5499, discount_percent: 18 });
});

test('prices that ended more than 30 days before the current price are ignored', () => {
  const history = [
    { price_bani: 1000, changed_at: daysAgo(200) }, // ended 100 days ago -> outside the window
    { price_bani: 3000, changed_at: daysAgo(100) },
    { price_bani: 2500, changed_at: daysAgo(1) },
  ];
  assert.equal(lowestPriceBeforeCurrent(history), 3000);
  assert.equal(getDiscountInfo(2500, history).discount_percent, 17);
});

test('a price increase is not shown as a discount', () => {
  const history = [{ price_bani: 1500, changed_at: daysAgo(40) }, { price_bani: 1800, changed_at: daysAgo(2) }];
  assert.deepEqual(getDiscountInfo(1800, history), { previous_price_bani: null, discount_percent: null });
});

test('"fake" discount: raising the price and lowering it back is not a discount', () => {
  const history = [
    { price_bani: 2000, changed_at: daysAgo(60) },
    { price_bani: 3000, changed_at: daysAgo(10) },
    { price_bani: 2000, changed_at: daysAgo(1) },
  ];
  assert.equal(getDiscountInfo(2000, history).previous_price_bani, null);
});
