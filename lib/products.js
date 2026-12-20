// Product database queries shared by the routes (catalog, product page, admin, recommendations).
const { db } = require('../database/db');
const { getDiscountInfo } = require('./pricing');

const PRODUCT_SELECT = `
  SELECT p.id, p.name, p.description, p.image, p.price_bani, p.stock, p.created_at, p.updated_at,
         p.category_id, c.slug AS category_slug, c.name AS category_name
  FROM products p
  JOIN categories c ON c.id = p.category_id`;

/** Adds discount information (from price history) and an in_stock flag to each product. */
function attachPricing(products) {
  if (products.length === 0) return products;

  const placeholders = products.map(() => '?').join(', ');
  const rows = db.prepare(
    `SELECT product_id, price_bani, changed_at FROM product_price_history
     WHERE product_id IN (${placeholders}) ORDER BY product_id, changed_at, id`
  ).all(...products.map((p) => p.id));

  // Group history rows by product id
  const historyByProduct = {};
  for (const row of rows) {
    (historyByProduct[row.product_id] ||= []).push(row);
  }

  return products.map((product) => ({
    ...product,
    in_stock: product.stock > 0,
    ...getDiscountInfo(product.price_bani, historyByProduct[product.id] || []),
  }));
}

// Allowed sort options. User input is mapped to these fixed SQL fragments, never inserted directly.
const SORT_OPTIONS = {
  newest: 'p.created_at DESC, p.id DESC',
  price_asc: 'p.price_bani ASC, p.name ASC',
  price_desc: 'p.price_bani DESC, p.name ASC',
  name: 'p.name ASC',
};

/**
 * Lists products with optional filters.
 * @param {{search?:string, category?:string, minPrice?:number, maxPrice?:number, sort?:string, ids?:number[], limit?:number}} filters
 *        minPrice / maxPrice are in bani.
 */
function findProducts(filters = {}) {
  const conditions = [];
  const params = [];

  if (filters.search) {
    conditions.push('p.name LIKE ?');
    params.push('%' + filters.search + '%');
  }
  if (filters.category) {
    conditions.push('c.slug = ?');
    params.push(filters.category);
  }
  if (filters.minPrice != null) {
    conditions.push('p.price_bani >= ?');
    params.push(filters.minPrice);
  }
  if (filters.maxPrice != null) {
    conditions.push('p.price_bani <= ?');
    params.push(filters.maxPrice);
  }
  if (filters.ids && filters.ids.length > 0) {
    conditions.push(`p.id IN (${filters.ids.map(() => '?').join(', ')})`);
    params.push(...filters.ids);
  }

  let sql = PRODUCT_SELECT;
  if (conditions.length > 0) sql += ' WHERE ' + conditions.join(' AND ');
  sql += ' ORDER BY ' + (SORT_OPTIONS[filters.sort] || SORT_OPTIONS.name);
  if (filters.limit) {
    sql += ' LIMIT ?';
    params.push(filters.limit);
  }
  return attachPricing(db.prepare(sql).all(...params));
}

/** Returns one product (with discount info) or undefined. */
function findProductById(id) {
  const product = db.prepare(PRODUCT_SELECT + ' WHERE p.id = ?').get(id);
  return product ? attachPricing([product])[0] : undefined;
}

/**
 * A6 - Recommendations: products from the same category, excluding the current product.
 * Products in stock come first, then the ones with the closest price.
 */
function findRecommendations(product, limit = 4) {
  const rows = db.prepare(
    `${PRODUCT_SELECT}
     WHERE p.category_id = ? AND p.id <> ?
     ORDER BY (p.stock > 0) DESC, ABS(p.price_bani - ?) ASC, p.name ASC
     LIMIT ?`
  ).all(product.category_id, product.id, product.price_bani, limit);
  return attachPricing(rows);
}

module.exports = { findProducts, findProductById, findRecommendations, SORT_OPTIONS };
