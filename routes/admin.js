// Administrator-only endpoints. Every route in this file is protected by requireAdmin (see server.js).
const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const multer = require('multer');
const { db, UPLOADS_DIR } = require('../database/db');
const HttpError = require('../lib/http-error');
const { withItems, ORDER_STATUSES } = require('../lib/orders');
const { parseImportFile, importProducts } = require('../lib/importer');
const { cleanText, toInteger, isValidDate } = require('../lib/validation');

const router = express.Router();

// ---------- Dashboard ----------

// GET /api/admin/stats - numbers shown at the top of the admin dashboard
router.get('/stats', (req, res) => {
  const one = (sql) => db.prepare(sql).get().n;
  res.json({
    products: one('SELECT COUNT(*) AS n FROM products'),
    out_of_stock: one('SELECT COUNT(*) AS n FROM products WHERE stock = 0'),
    orders: one('SELECT COUNT(*) AS n FROM orders'),
    new_orders: one("SELECT COUNT(*) AS n FROM orders WHERE status = 'New'"),
    revenue_bani: one("SELECT COALESCE(SUM(total_bani), 0) AS n FROM orders WHERE status <> 'Cancelled'"),
  });
});

// ---------- Orders ----------

// GET /api/admin/orders?status= - all received orders
router.get('/orders', (req, res) => {
  const status = req.query.status;
  if (status && !ORDER_STATUSES.includes(status)) return res.status(400).json({ error: 'Unknown status.' });
  const orders = status
    ? db.prepare('SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC, id DESC').all(status)
    : db.prepare('SELECT * FROM orders ORDER BY created_at DESC, id DESC').all();
  res.json({ orders: orders.map(withItems) });
});

// PATCH /api/admin/orders/:orderNumber/status  body: { status }
router.patch('/orders/:orderNumber/status', (req, res) => {
  const status = req.body.status;
  if (!ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Status must be one of: ${ORDER_STATUSES.join(', ')}.` });
  }
  const result = db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE order_number = ?")
    .run(status, String(req.params.orderNumber));
  if (result.changes === 0) return res.status(404).json({ error: 'Order not found.' });
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(String(req.params.orderNumber));
  res.json({ order: withItems(order) });
});

// ---------- Discount codes (A8) ----------

/** Validates a discount code body. Returns { errors, data }. */
function validateDiscountCode(body) {
  const errors = [];
  const code = cleanText(body.code, 3, 30);
  const value = toInteger(body.value);
  const maxUses = body.max_uses === null || body.max_uses === '' || body.max_uses === undefined ? null : toInteger(body.max_uses);

  if (!code || !/^[A-Za-z0-9_-]+$/.test(code)) errors.push('Code must have 3-30 characters: letters, digits, "-" or "_".');
  if (!['percent', 'fixed'].includes(body.type)) errors.push('Type must be "percent" or "fixed".');
  if (body.type === 'percent' && (value === null || value < 1 || value > 100)) errors.push('Percentage must be between 1 and 100.');
  if (body.type === 'fixed' && (value === null || value < 1 || value > 10000000)) errors.push('Fixed value must be a positive amount in bani.');
  if (!isValidDate(body.starts_at)) errors.push('Start date must be a valid date (YYYY-MM-DD).');
  if (!isValidDate(body.expires_at)) errors.push('Expiration date must be a valid date (YYYY-MM-DD).');
  if (isValidDate(body.starts_at) && isValidDate(body.expires_at) && body.expires_at < body.starts_at) {
    errors.push('Expiration date cannot be before the start date.');
  }
  if (body.max_uses !== null && body.max_uses !== '' && body.max_uses !== undefined && (maxUses === null || maxUses < 1)) {
    errors.push('Maximum uses must be a positive whole number or empty for unlimited.');
  }
  const isActive = body.is_active === true || body.is_active === 1 || body.is_active === '1' ? 1 : 0;

  return { errors, data: { code: code && code.toUpperCase(), type: body.type, value, startsAt: body.starts_at, expiresAt: body.expires_at, maxUses, isActive } };
}

// GET /api/admin/discount-codes
router.get('/discount-codes', (req, res) => {
  res.json({ discount_codes: db.prepare('SELECT * FROM discount_codes ORDER BY created_at DESC, id DESC').all() });
});

// POST /api/admin/discount-codes
router.post('/discount-codes', (req, res) => {
  const { errors, data } = validateDiscountCode(req.body);
  if (errors.length > 0) return res.status(400).json({ error: 'Invalid discount code.', details: errors });
  if (db.prepare('SELECT 1 FROM discount_codes WHERE code = ?').get(data.code)) {
    return res.status(409).json({ error: `The code ${data.code} already exists.` });
  }
  const result = db.prepare(
    'INSERT INTO discount_codes (code, type, value, starts_at, expires_at, max_uses, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(data.code, data.type, data.value, data.startsAt, data.expiresAt, data.maxUses, data.isActive);
  res.status(201).json({ discount_code: db.prepare('SELECT * FROM discount_codes WHERE id = ?').get(Number(result.lastInsertRowid)) });
});

// PUT /api/admin/discount-codes/:id  (the usage counter is never changed by this route)
router.put('/discount-codes/:id', (req, res) => {
  const id = toInteger(req.params.id);
  if (!id || !db.prepare('SELECT 1 FROM discount_codes WHERE id = ?').get(id)) return res.status(404).json({ error: 'Discount code not found.' });
  const { errors, data } = validateDiscountCode(req.body);
  if (errors.length > 0) return res.status(400).json({ error: 'Invalid discount code.', details: errors });
  if (db.prepare('SELECT 1 FROM discount_codes WHERE code = ? AND id <> ?').get(data.code, id)) {
    return res.status(409).json({ error: `The code ${data.code} already exists.` });
  }
  db.prepare('UPDATE discount_codes SET code = ?, type = ?, value = ?, starts_at = ?, expires_at = ?, max_uses = ?, is_active = ? WHERE id = ?')
    .run(data.code, data.type, data.value, data.startsAt, data.expiresAt, data.maxUses, data.isActive, id);
  res.json({ discount_code: db.prepare('SELECT * FROM discount_codes WHERE id = ?').get(id) });
});

// DELETE /api/admin/discount-codes/:id  (orders keep the code text, so history is not lost)
router.delete('/discount-codes/:id', (req, res) => {
  const id = toInteger(req.params.id);
  const result = id ? db.prepare('DELETE FROM discount_codes WHERE id = ?').run(id) : { changes: 0 };
  if (result.changes === 0) return res.status(404).json({ error: 'Discount code not found.' });
  res.status(204).end();
});

// ---------- File uploads ----------

// Files are kept in memory first (max size enforced by multer), then validated before saving.
const jsonUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 1024 * 1024, files: 1 } });
const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

// POST /api/admin/import - A11 JSON catalog import (multipart form field "file")
router.post('/import', jsonUpload.single('file'), (req, res) => {
  if (!req.file) throw new HttpError(400, 'Please choose a JSON file to upload.');
  if (!req.file.originalname.toLowerCase().endsWith('.json')) throw new HttpError(400, 'Only .json files can be imported.');
  const list = parseImportFile(req.file.buffer.toString('utf8').replace(/^\uFEFF/, ''));
  const summary = importProducts(list);
  res.status(summary.imported > 0 ? 201 : 200).json(summary);
});

// Recognise real image files by their first bytes ("magic numbers"), not only by the file name.
function detectImageType(buffer) {
  if (buffer.length > 8 && buffer[0] === 0x89 && buffer.toString('ascii', 1, 4) === 'PNG') return 'png';
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.length > 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

// POST /api/admin/uploads - upload a product image (multipart form field "image"), returns its public path
router.post('/uploads', imageUpload.single('image'), (req, res) => {
  if (!req.file) throw new HttpError(400, 'Please choose an image file.');
  const type = detectImageType(req.file.buffer);
  if (!type) throw new HttpError(400, 'Only PNG, JPEG and WebP images are allowed.');
  const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${type}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, fileName), req.file.buffer);
  res.status(201).json({ image: '/uploads/' + fileName });
});

module.exports = router;
