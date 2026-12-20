// Opens the SQLite database (built-in node:sqlite module) and exposes small helpers.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config');

const DB_PATH = path.join(config.dataDir, 'paperly.db');
const UPLOADS_DIR = path.join(config.dataDir, 'uploads');

// Make sure the data folders exist before opening the database file.
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');    // SQLite only enforces foreign keys when this is enabled
db.exec('PRAGMA journal_mode = WAL;');   // better behaviour with concurrent reads
db.exec('PRAGMA busy_timeout = 5000;');

/**
 * Runs `work` inside a database transaction.
 * If `work` throws, every change is rolled back, so the data never ends up half-updated.
 */
function transaction(work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/** True if the tables already exist (used to initialise a fresh installation automatically). */
function isInitialized() {
  const row = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'products'").get();
  return Boolean(row);
}

/** Creates all tables from schema.sql. */
function createSchema() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  db.exec(schema);
}

/** Deletes all tables (used by "npm run db:init" to start from a clean state). */
function dropAllTables() {
  db.exec('PRAGMA foreign_keys = OFF;');
  const tables = ['order_items', 'orders', 'discount_codes', 'product_price_history', 'products', 'categories', 'sessions', 'users'];
  for (const table of tables) {
    db.exec(`DROP TABLE IF EXISTS ${table}`);
  }
  db.exec('PRAGMA foreign_keys = ON;');
}

module.exports = { db, transaction, isInitialized, createSchema, dropAllTables, DB_PATH, UPLOADS_DIR };
