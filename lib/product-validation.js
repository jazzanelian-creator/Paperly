// Validation of product data sent by administrators (create / update form and REST API).
const { db } = require('../database/db');
const { cleanText, toInteger, isIntegerInRange, isValidImagePath } = require('./validation');

const MAX_PRICE_BANI = 10000000; // 100,000 RON
const MAX_STOCK = 100000;

/**
 * Validates a product body: { name, description, category_id, price_bani, stock, image }.
 * Returns { errors: string[], data }. `data` contains the cleaned values when errors is empty.
 */
function validateProduct(body) {
  const errors = [];
  const name = cleanText(body.name, 2, 100);
  const description = cleanText(body.description, 10, 2000);
  const categoryId = toInteger(body.category_id);
  const priceBani = toInteger(body.price_bani);
  const stock = toInteger(body.stock);
  const image = body.image;

  if (!name) errors.push('Name must have between 2 and 100 characters.');
  if (!description) errors.push('Description must have between 10 and 2000 characters.');
  if (categoryId === null || !db.prepare('SELECT 1 FROM categories WHERE id = ?').get(categoryId)) {
    errors.push('Please choose an existing category.');
  }
  if (!isIntegerInRange(priceBani, 1, MAX_PRICE_BANI)) errors.push('Price must be a positive amount (max 100,000 RON).');
  if (!isIntegerInRange(stock, 0, MAX_STOCK)) errors.push('Stock must be a whole number between 0 and 100,000.');
  if (!isValidImagePath(image)) errors.push('Please choose a valid product image.');

  return { errors, data: { name, description, categoryId, priceBani, stock, image } };
}

module.exports = { validateProduct, MAX_PRICE_BANI, MAX_STOCK };
