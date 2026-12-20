// Product and category endpoints (A3 - REST API).
// GET endpoints are public; POST / PUT / DELETE require an administrator.
const express = require('express');
const { db, transaction } = require('../database/db');
const { requireAdmin } = require('../middleware/auth');
const { findProducts, findProductById, findRecommendations, SORT_OPTIONS } = require('../lib/products');
const { validateProduct } = require('../lib/product-validation');
const { ronToBani, toInteger } = require('../lib/validation');

const router = express.Router();

// GET /api/categories
router.get('/categories', (req, res) => {
  const categories = db.prepare(
    `SELECT c.id, c.slug, c.name, c.description, COUNT(p.id) AS product_count
     FROM categories c LEFT JOIN products p ON p.category_id = c.id
     GROUP BY c.id ORDER BY c.id`
  ).all();
  res.json({ categories });
});

// GET /api/products?search=&category=&minPrice=&maxPrice=&sort=&ids=
// minPrice / maxPrice are in RON; sort is one of: newest, price_asc, price_desc, name
router.get('/products', (req, res) => {
  const errors = [];
  const filters = {};

  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    filters.search = req.query.search.trim().slice(0, 100);
  }
  if (typeof req.query.category === 'string' && req.query.category) {
    filters.category = req.query.category;
  }
  for (const [param, key] of [['minPrice', 'minPrice'], ['maxPrice', 'maxPrice']]) {
    if (req.query[param] !== undefined && req.query[param] !== '') {
      const bani = ronToBani(req.query[param]);
      if (bani === null) errors.push(`${param} must be a positive number in RON.`);
      else filters[key] = bani;
    }
  }
  if (req.query.sort !== undefined && req.query.sort !== '') {
    if (!SORT_OPTIONS[req.query.sort]) errors.push(`sort must be one of: ${Object.keys(SORT_OPTIONS).join(', ')}.`);
    else filters.sort = req.query.sort;
  }
  if (typeof req.query.ids === 'string' && req.query.ids) {
    const ids = req.query.ids.split(',').map(toInteger).filter((id) => id !== null && id > 0).slice(0, 50);
    filters.ids = ids.length > 0 ? ids : [0];
  }
  const limit = toInteger(req.query.limit);
  if (limit !== null && limit > 0) filters.limit = Math.min(limit, 100);

  if (errors.length > 0) return res.status(400).json({ error: 'Invalid filter values.', details: errors });
  res.json({ products: findProducts(filters) });
});

// GET /api/products/:id
router.get('/products/:id', (req, res) => {
  const id = toInteger(req.params.id);
  const product = id && findProductById(id);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  res.json({ product });
});

// GET /api/products/:id/recommendations (A6)
router.get('/products/:id/recommendations', (req, res) => {
  const id = toInteger(req.params.id);
  const product = id && findProductById(id);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  res.json({ products: findRecommendations(product) });
});

// POST /api/products (admin) - create a product
router.post('/products', requireAdmin, (req, res) => {
  const { errors, data } = validateProduct(req.body);
  if (errors.length > 0) return res.status(400).json({ error: 'Invalid product data.', details: errors });
  if (db.prepare('SELECT 1 FROM products WHERE name = ?').get(data.name)) {
    return res.status(409).json({ error: `A product named "${data.name}" already exists.` });
  }

  const productId = transaction(() => {
    const result = db.prepare(
      'INSERT INTO products (category_id, name, description, image, price_bani, stock) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(data.categoryId, data.name, data.description, data.image, data.priceBani, data.stock);
    const id = Number(result.lastInsertRowid);
    // first entry of the price history
    db.prepare('INSERT INTO product_price_history (product_id, price_bani) VALUES (?, ?)').run(id, data.priceBani);
    return id;
  });
  res.status(201).json({ product: findProductById(productId) });
});

// PUT /api/products/:id (admin) - replace all editable fields of a product
router.put('/products/:id', requireAdmin, (req, res) => {
  const id = toInteger(req.params.id);
  const existing = id && db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Product not found.' });

  const { errors, data } = validateProduct(req.body);
  if (errors.length > 0) return res.status(400).json({ error: 'Invalid product data.', details: errors });
  if (db.prepare('SELECT 1 FROM products WHERE name = ? AND id <> ?').get(data.name, id)) {
    return res.status(409).json({ error: `Another product named "${data.name}" already exists.` });
  }

  transaction(() => {
    db.prepare(
      `UPDATE products SET category_id = ?, name = ?, description = ?, image = ?, price_bani = ?, stock = ?,
       updated_at = datetime('now') WHERE id = ?`
    ).run(data.categoryId, data.name, data.description, data.image, data.priceBani, data.stock, id);
    // Record the new price only when it actually changed
    if (data.priceBani !== existing.price_bani) {
      db.prepare('INSERT INTO product_price_history (product_id, price_bani) VALUES (?, ?)').run(id, data.priceBani);
    }
  });
  res.json({ product: findProductById(id) });
});

// DELETE /api/products/:id (admin)
// Existing orders keep their copy of the product name and price (order_items.product_id becomes NULL).
router.delete('/products/:id', requireAdmin, (req, res) => {
  const id = toInteger(req.params.id);
  const result = id ? db.prepare('DELETE FROM products WHERE id = ?').run(id) : { changes: 0 };
  if (result.changes === 0) return res.status(404).json({ error: 'Product not found.' });
  res.status(204).end();
});

module.exports = router;
