// "npm run db:init": deletes all tables, recreates them from schema.sql and inserts the demo data.
const { db, transaction, dropAllTables, createSchema, DB_PATH } = require('./db');
const { seedDatabase } = require('./seed');

dropAllTables();
createSchema();
transaction(() => seedDatabase(db));

const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
console.log(`Database initialised at ${DB_PATH}`);
console.log(`  categories: ${count('categories')}, products: ${count('products')}, users: ${count('users')},`
  + ` discount codes: ${count('discount_codes')}, orders: ${count('orders')}`);
