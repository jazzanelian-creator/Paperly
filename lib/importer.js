// A11 - Product catalog import from a JSON file.
// Expected file content: an array of products (or { "products": [...] }), for example:
//   [{ "name": "Kraft Notebook", "category": "notebooks", "description": "...", "price": 21.50, "stock": 40 }]
// "category" may be the category slug or name. "price" is in RON (VAT included). "image" is optional.
const { db, transaction } = require('../database/db');
const HttpError = require('./http-error');
const { cleanText, ronToBani, isIntegerInRange, isValidImagePath } = require('./validation');
const { MAX_PRICE_BANI, MAX_STOCK } = require('./product-validation');

// Image used when an imported product has no image
const DEFAULT_IMAGES = {
  notebooks: '/images/products/default-notebooks.svg',
  'writing-supplies': '/images/products/default-writing-supplies.svg',
  planners: '/images/products/default-planners.svg',
};

/** Parses the uploaded file text. Throws HttpError 400 with a clear message if it is not usable JSON. */
function parseImportFile(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new HttpError(400, 'The file is not valid JSON: ' + error.message);
  }
  const list = Array.isArray(parsed) ? parsed : parsed && parsed.products;
  if (!Array.isArray(list)) {
    throw new HttpError(400, 'The JSON file must contain an array of products or an object with a "products" array.');
  }
  if (list.length === 0) throw new HttpError(400, 'The JSON file does not contain any products.');
  if (list.length > 500) throw new HttpError(400, 'A single import can contain at most 500 products.');
  return list;
}

/**
 * Validates every product, inserts the valid ones (in one transaction) and returns a summary:
 * { total, imported, skipped, results: [{ index, name, status: 'imported' | 'error', errors }] }
 */
function importProducts(list) {
  const categories = db.prepare('SELECT id, slug, name FROM categories').all();
  const existingNames = new Set(db.prepare('SELECT name FROM products').all().map((p) => p.name.toLowerCase()));
  const namesInFile = new Set();
  const results = [];
  const valid = [];

  list.forEach((item, index) => {
    const errors = [];
    const position = index + 1; // human-friendly numbering (1, 2, 3 ...)

    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      results.push({ index: position, name: null, status: 'error', errors: ['Entry is not a JSON object.'] });
      return;
    }

    // Required fields
    for (const field of ['name', 'category', 'description', 'price', 'stock']) {
      if (item[field] === undefined || item[field] === null || item[field] === '') errors.push(`Missing required field "${field}".`);
    }

    const name = item.name === undefined ? null : cleanText(item.name, 2, 100);
    const description = item.description === undefined ? null : cleanText(item.description, 10, 2000);
    if (item.name !== undefined && !name) errors.push('Name must be text with 2 to 100 characters.');
    if (item.description !== undefined && !description) errors.push('Description must be text with 10 to 2000 characters.');

    // Price: positive RON amount with max two decimals
    let priceBani = null;
    if (item.price !== undefined && item.price !== null && item.price !== '') {
      priceBani = ronToBani(item.price);
      if (priceBani === null || priceBani < 1 || priceBani > MAX_PRICE_BANI) {
        errors.push(`Invalid price "${item.price}": use a positive number in RON with at most 2 decimals (e.g. 19.99).`);
        priceBani = null;
      }
    }

    // Stock: whole number >= 0
    if (item.stock !== undefined && item.stock !== null && item.stock !== '' && !isIntegerInRange(item.stock, 0, MAX_STOCK)) {
      errors.push(`Invalid stock "${item.stock}": use a whole number between 0 and ${MAX_STOCK}.`);
    }

    // Category must exist (slug or name, case-insensitive)
    let category = null;
    if (typeof item.category === 'string' && item.category.trim()) {
      const wanted = item.category.trim().toLowerCase();
      category = categories.find((c) => c.slug === wanted || c.name.toLowerCase() === wanted);
      if (!category) {
        errors.push(`Unknown category "${item.category}". Allowed: ${categories.map((c) => c.slug).join(', ')}.`);
      }
    } else if (item.category !== undefined && item.category !== null && item.category !== '') {
      errors.push('Category must be text.');
    }

    // Optional image
    if (item.image !== undefined && !isValidImagePath(item.image)) {
      errors.push('Image must be a path such as /images/products/name.svg or /uploads/name.png.');
    }

    // Duplicate detection: same name already in the database or earlier in the same file
    if (name) {
      const key = name.toLowerCase();
      if (existingNames.has(key)) errors.push(`Duplicate: a product named "${name}" already exists in the catalog.`);
      else if (namesInFile.has(key)) errors.push(`Duplicate: "${name}" appears more than once in this file.`);
      namesInFile.add(key);
    }

    if (errors.length > 0) {
      results.push({ index: position, name: name || (typeof item.name === 'string' ? item.name : null), status: 'error', errors });
    } else {
      valid.push({ position, name, description, priceBani, stock: item.stock, category, image: item.image || DEFAULT_IMAGES[category.slug] });
      results.push({ index: position, name, status: 'imported', errors: [] });
    }
  });

  // Insert all valid products at once; either all of them are saved or none.
  transaction(() => {
    const insertProduct = db.prepare(
      'INSERT INTO products (category_id, name, description, image, price_bani, stock) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const insertHistory = db.prepare('INSERT INTO product_price_history (product_id, price_bani) VALUES (?, ?)');
    for (const product of valid) {
      const result = insertProduct.run(product.category.id, product.name, product.description, product.image, product.priceBani, product.stock);
      insertHistory.run(Number(result.lastInsertRowid), product.priceBani);
    }
  });

  return { total: list.length, imported: valid.length, skipped: list.length - valid.length, results };
}

module.exports = { parseImportFile, importProducts };
