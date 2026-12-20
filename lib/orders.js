// Order calculation and creation. Totals are ALWAYS calculated here on the server from
// database prices, never taken from the browser.
const crypto = require('node:crypto');
const { db, transaction } = require('../database/db');
const HttpError = require('./http-error');
const { getCodeProblem, calculateDiscount } = require('./discounts');
const { cleanText, isValidEmail, isValidPhone, toInteger } = require('./validation');

const DELIVERY_METHODS = {
  courier: { label: 'Courier delivery (2-3 working days)', fee_bani: 1999 },
  locker: { label: 'Parcel locker pickup', fee_bani: 1299 },
};
const PAYMENT_METHODS = {
  cash_on_delivery: { label: 'Cash on delivery' },
};
const FREE_SHIPPING_FROM_BANI = 25000; // free delivery for orders of at least 250 RON (after discount)
const MAX_QUANTITY_PER_PRODUCT = 99;
const ORDER_STATUSES = ['New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'];

/**
 * Validates the cart sent by the browser: [{ product_id, quantity }].
 * Merges duplicate products. Throws HttpError 400 for invalid input.
 */
function normalizeItems(items) {
  if (!Array.isArray(items) || items.length === 0) throw new HttpError(400, 'The cart is empty.');
  if (items.length > 50) throw new HttpError(400, 'Too many different products in the cart.');

  const quantities = new Map();
  for (const item of items) {
    const productId = toInteger(item && item.product_id);
    const quantity = toInteger(item && item.quantity);
    if (productId === null || productId < 1 || quantity === null || quantity < 1 || quantity > MAX_QUANTITY_PER_PRODUCT) {
      throw new HttpError(400, 'Invalid product or quantity in the cart.');
    }
    quantities.set(productId, (quantities.get(productId) || 0) + quantity);
  }
  return [...quantities].map(([product_id, quantity]) => ({ product_id, quantity }));
}

/**
 * Calculates the cart lines, subtotal, discount, shipping and total.
 * Does not change the database. Returns `problems` (stock issues) and `discount_error` instead of throwing,
 * so the cart page can show them. createOrder() treats them as errors.
 */
function priceOrder({ items, discountCode, deliveryMethod }) {
  const lines = [];
  const problems = [];
  const getProduct = db.prepare('SELECT id, name, image, price_bani, stock FROM products WHERE id = ?');

  for (const item of normalizeItems(items)) {
    const product = getProduct.get(item.product_id);
    if (!product) {
      problems.push({ product_id: item.product_id, message: 'This product is no longer available.' });
      continue;
    }
    if (product.stock === 0) {
      problems.push({ product_id: product.id, message: `${product.name} is out of stock.` });
    } else if (item.quantity > product.stock) {
      problems.push({ product_id: product.id, message: `Only ${product.stock} x ${product.name} available.` });
    }
    lines.push({
      product_id: product.id,
      name: product.name,
      image: product.image,
      stock: product.stock,
      unit_price_bani: product.price_bani,
      quantity: item.quantity,
      line_total_bani: product.price_bani * item.quantity,
    });
  }

  const subtotal = lines.reduce((sum, line) => sum + line.line_total_bani, 0);

  // Discount code (optional)
  let discount = 0;
  let appliedCode = null;
  let discountError = null;
  const codeText = typeof discountCode === 'string' ? discountCode.trim() : '';
  if (codeText) {
    const code = db.prepare('SELECT * FROM discount_codes WHERE code = ?').get(codeText);
    discountError = getCodeProblem(code);
    if (!discountError) {
      discount = calculateDiscount(code, subtotal);
      appliedCode = code;
    }
  }

  // Shipping (only known once a delivery method is selected)
  let shipping = 0;
  if (deliveryMethod) {
    const method = DELIVERY_METHODS[deliveryMethod];
    if (!method) throw new HttpError(400, 'Invalid delivery method.');
    shipping = subtotal - discount >= FREE_SHIPPING_FROM_BANI ? 0 : method.fee_bani;
  }

  const total = subtotal - discount + shipping;
  return {
    lines,
    problems,
    subtotal_bani: subtotal,
    discount_code: appliedCode ? appliedCode.code : null,
    discount_bani: discount,
    discount_error: discountError,
    shipping_bani: shipping,
    total_bani: total,
    vat_included_bani: Math.round(total - total / 1.21), // Romanian standard VAT rate: 21%
    appliedCode,
  };
}

/** Validates the checkout form fields. Throws HttpError 400 with a list of errors. */
function validateCustomer(body) {
  const errors = [];
  const fullName = cleanText(body.full_name, 3, 100);
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const address = cleanText(body.address, 10, 300);

  if (!fullName) errors.push('Full name must have between 3 and 100 characters.');
  if (!isValidPhone(phone)) errors.push('Phone number must contain 10 to 15 digits.');
  if (!isValidEmail(email)) errors.push('Email address is not valid.');
  if (!address) errors.push('Delivery address must have between 10 and 300 characters.');
  if (!DELIVERY_METHODS[body.delivery_method]) errors.push('Please choose a delivery method.');
  if (!PAYMENT_METHODS[body.payment_method]) errors.push('Please choose a payment method.');

  if (errors.length > 0) throw new HttpError(400, 'Please correct the checkout form.', errors);
  return { fullName, phone, email, address };
}

/** Unique order number such as PAP-20261220-4F9A1C. */
function generateOrderNumber() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `PAP-${date}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

/**
 * Creates an order inside ONE database transaction:
 *   1. re-calculate prices and check stock,
 *   2. validate the discount code and count its use,
 *   3. insert the order and its items,
 *   4. decrease product stock.
 * If any step fails, everything is rolled back (no order without stock update, and vice versa).
 */
function createOrder(userId, body) {
  const customer = validateCustomer(body);

  return transaction(() => {
    const quote = priceOrder({ items: body.items, discountCode: body.discount_code, deliveryMethod: body.delivery_method });

    if (quote.problems.length > 0) {
      throw new HttpError(409, 'Some products are not available in the requested quantity.', quote.problems.map((p) => p.message));
    }
    if (quote.discount_error) throw new HttpError(400, quote.discount_error);

    if (quote.appliedCode) {
      // The extra WHERE condition guarantees the usage limit even with simultaneous orders.
      const usage = db.prepare(
        'UPDATE discount_codes SET used_count = used_count + 1 WHERE id = ? AND (max_uses IS NULL OR used_count < max_uses)'
      ).run(quote.appliedCode.id);
      if (usage.changes === 0) throw new HttpError(400, 'This discount code has reached its usage limit.');
    }

    let orderNumber = generateOrderNumber();
    while (db.prepare('SELECT 1 FROM orders WHERE order_number = ?').get(orderNumber)) {
      orderNumber = generateOrderNumber();
    }

    const result = db.prepare(
      `INSERT INTO orders (order_number, user_id, customer_name, phone, email, address, delivery_method, payment_method,
                           subtotal_bani, discount_code, discount_bani, shipping_bani, total_bani, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New')`
    ).run(orderNumber, userId, customer.fullName, customer.phone, customer.email, customer.address,
      body.delivery_method, body.payment_method, quote.subtotal_bani, quote.discount_code,
      quote.discount_bani, quote.shipping_bani, quote.total_bani);
    const orderId = Number(result.lastInsertRowid);

    const insertItem = db.prepare(
      `INSERT INTO order_items (order_id, product_id, product_name, unit_price_bani, quantity, line_total_bani)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const decreaseStock = db.prepare(
      "UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ? AND stock >= ?"
    );
    for (const line of quote.lines) {
      insertItem.run(orderId, line.product_id, line.name, line.unit_price_bani, line.quantity, line.line_total_bani);
      const update = decreaseStock.run(line.quantity, line.product_id, line.quantity);
      if (update.changes === 0) throw new HttpError(409, `Not enough stock for ${line.name}.`);
    }

    return getOrderByNumber(orderNumber);
  });
}

/** Returns an order with its items, or undefined. */
function getOrderByNumber(orderNumber) {
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
  if (!order) return undefined;
  return withItems(order);
}

function withItems(order) {
  const items = db.prepare(
    'SELECT product_id, product_name, unit_price_bani, quantity, line_total_bani FROM order_items WHERE order_id = ? ORDER BY id'
  ).all(order.id);
  return {
    ...order,
    delivery_label: DELIVERY_METHODS[order.delivery_method]?.label || order.delivery_method,
    payment_label: PAYMENT_METHODS[order.payment_method]?.label || order.payment_method,
    items,
  };
}

/** All orders of one customer (newest first), with items. */
function getOrdersForUser(userId) {
  return db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC').all(userId).map(withItems);
}

module.exports = {
  priceOrder, createOrder, getOrderByNumber, getOrdersForUser, withItems,
  DELIVERY_METHODS, PAYMENT_METHODS, ORDER_STATUSES, FREE_SHIPPING_FROM_BANI,
};
