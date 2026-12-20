// Customer order endpoints: price preview, checkout, order history and order details.
const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { priceOrder, createOrder, getOrderByNumber, getOrdersForUser, DELIVERY_METHODS, PAYMENT_METHODS, FREE_SHIPPING_FROM_BANI } = require('../lib/orders');

const router = express.Router();

/** Removes internal fields before sending a price calculation to the browser. */
function publicQuote(quote) {
  const { appliedCode, ...rest } = quote;
  return rest;
}

// GET /api/orders/options - delivery and payment methods shown on the checkout page
router.get('/options', (req, res) => {
  res.json({ delivery_methods: DELIVERY_METHODS, payment_methods: PAYMENT_METHODS, free_shipping_from_bani: FREE_SHIPPING_FROM_BANI });
});

// POST /api/orders/quote - calculates cart totals from database prices (used by cart and checkout pages)
// Body: { items: [{ product_id, quantity }], discount_code?, delivery_method? }
router.post('/quote', (req, res) => {
  const quote = priceOrder({ items: req.body.items, discountCode: req.body.discount_code, deliveryMethod: req.body.delivery_method });
  res.json(publicQuote(quote));
});

// POST /api/orders - place an order (logged-in customers)
router.post('/', requireAuth, (req, res) => {
  const order = createOrder(req.user.id, req.body);
  res.status(201).json({ order });
});

// GET /api/orders - the logged-in user's own orders ("My Orders")
router.get('/', requireAuth, (req, res) => {
  res.json({ orders: getOrdersForUser(req.user.id) });
});

// GET /api/orders/:orderNumber - one order; only its owner or an administrator can see it
router.get('/:orderNumber', requireAuth, (req, res) => {
  const order = getOrderByNumber(String(req.params.orderNumber));
  // 404 (not 403) for other people's orders, so order numbers of other customers cannot be discovered
  if (!order || (order.user_id !== req.user.id && req.user.role !== 'admin')) {
    return res.status(404).json({ error: 'Order not found.' });
  }
  res.json({ order });
});

module.exports = router;
