// Fictional demonstration data for Paperly.
// Called by database/init.js (manual reset) and by server.js (first start on an empty database).
const bcrypt = require('bcryptjs');
const config = require('../config');

/** Returns a UTC date string 'YYYY-MM-DD HH:MM:SS' for `days` days ago. */
function daysAgo(days) {
  const date = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

/** Returns a 'YYYY-MM-DD' date string `days` days from today (negative = in the past). */
function dayOffset(days) {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

const categories = [
  { slug: 'notebooks', name: 'Notebooks', description: 'Notebooks for lectures, journaling and sketching.' },
  { slug: 'writing-supplies', name: 'Writing Supplies', description: 'Pens, pencils and highlighters for everyday writing.' },
  { slug: 'planners', name: 'Planners', description: 'Planners that keep days, weeks and semesters organised.' },
];

// price history: list of [days ago, price in bani]. The last entry is the current price.
// Products with a lower current price than their 30-day minimum are shown as discounted.
const products = [
  // Notebooks
  { category: 'notebooks', name: 'A4 Notebook', image: 'a4-notebook.svg', stock: 40, created: 120,
    description: 'Large A4 notebook with 96 sheets of smooth 90 g/m² paper and a sturdy linen-textured cover. A practical choice for lecture notes, diagrams and project planning.',
    history: [[120, 2899]] },
  { category: 'notebooks', name: 'A5 Notebook', image: 'a5-notebook.svg', stock: 55, created: 95,
    description: 'Compact A5 notebook with 80 dotted sheets, rounded corners and an elastic closure band. Small enough for a backpack, large enough for daily notes.',
    history: [[95, 2499], [5, 1999]] },
  { category: 'notebooks', name: 'Ruled Notebook', image: 'ruled-notebook.svg', stock: 60, created: 80,
    description: 'Classic ruled notebook with 7 mm line spacing and a margin on every page. The 100 g/m² paper keeps ink from bleeding through.',
    history: [[80, 1799]] },
  { category: 'notebooks', name: 'Graph Notebook', image: 'graph-notebook.svg', stock: 35, created: 70,
    description: 'Squared 5 mm grid notebook designed for mathematics, engineering sketches and charts. Includes a numbered index page at the front.',
    history: [[70, 1999]] },
  { category: 'notebooks', name: 'Spiral Notebook', image: 'spiral-notebook.svg', stock: 25, created: 15,
    description: 'Double-wire spiral notebook that opens completely flat. Perforated pages tear out cleanly, and three colour dividers separate subjects.',
    history: [[15, 2299]] },

  // Writing supplies
  { category: 'writing-supplies', name: 'Blue Ballpoint Pen', image: 'blue-ballpoint-pen.svg', stock: 200, created: 110,
    description: 'Smooth 0.7 mm ballpoint pen with quick-drying blue ink and a soft rubber grip for long writing sessions.',
    history: [[110, 399]] },
  { category: 'writing-supplies', name: 'Black Ballpoint Pen', image: 'black-ballpoint-pen.svg', stock: 180, created: 110,
    description: 'Reliable 0.7 mm ballpoint pen with deep black ink, ideal for exams, forms and signatures. Retractable tip with a metal clip.',
    history: [[110, 399]] },
  { category: 'writing-supplies', name: 'HB Pencil', image: 'hb-pencil.svg', stock: 300, created: 100,
    description: 'Hexagonal HB graphite pencil made from responsibly sourced wood, with an eraser tip. Balanced hardness for writing and light sketching.',
    history: [[100, 249]] },
  { category: 'writing-supplies', name: 'Highlighter', image: 'highlighter.svg', stock: 90, created: 90,
    description: 'Fluorescent yellow highlighter with a chisel tip for broad and fine lines. Water-based ink that does not smear printed text.',
    history: [[90, 799], [4, 599]] },
  { category: 'writing-supplies', name: 'Fountain Pen', image: 'fountain-pen.svg', stock: 3, created: 8,
    description: 'Elegant fountain pen with a stainless steel medium nib and a converter for bottled ink. Supplied with two blue ink cartridges.',
    history: [[8, 8999]] },

  // Planners
  { category: 'planners', name: 'Daily Planner', image: 'daily-planner.svg', stock: 30, created: 60,
    description: 'Undated daily planner with one page per day, hourly time slots from 7:00 to 21:00 and space for priorities and notes.',
    history: [[60, 4999]] },
  { category: 'planners', name: 'Weekly Planner', image: 'weekly-planner.svg', stock: 28, created: 90,
    description: 'Weekly planner with a two-page week overview, habit tracker and monthly goals section. Hardcover with a ribbon bookmark.',
    // Price went down to 54.99 twenty days ago, then up, then down again: the reference price is the 30-day minimum (54.99).
    history: [[90, 6499], [20, 5499], [12, 5999], [3, 4499]] },
  { category: 'planners', name: 'Monthly Planner', image: 'monthly-planner.svg', stock: 45, created: 50,
    description: 'Slim monthly planner with a full calendar spread for every month, a yearly overview and pages for budgeting and reminders.',
    history: [[50, 3499]] },
  { category: 'planners', name: 'Academic Planner', image: 'academic-planner.svg', stock: 0, created: 40,
    description: 'Planner built around the university year from October to September, with timetable pages, exam countdowns and assignment trackers.',
    history: [[40, 5499]] },
  { category: 'planners', name: 'Personal Planner', image: 'personal-planner.svg', stock: 20, created: 2,
    description: 'Flexible personal planner with goal-setting pages, a mood tracker and blank sections for lists, ideas and memories.',
    history: [[2, 6999]] },
];

const discountCodes = [
  { code: 'WELCOME10', type: 'percent', value: 10, starts: -30, expires: 365, max_uses: null, used: 0, active: 1 },
  { code: 'PAPER20', type: 'fixed', value: 2000, starts: -10, expires: 60, max_uses: 100, used: 3, active: 1 },
  { code: 'SUMMER15', type: 'percent', value: 15, starts: -200, expires: -100, max_uses: null, used: 12, active: 1 }, // expired
  { code: 'LIMITED5', type: 'fixed', value: 500, starts: -10, expires: 30, max_uses: 2, used: 2, active: 1 },         // fully used
  { code: 'PAUSED25', type: 'percent', value: 25, starts: -10, expires: 30, max_uses: null, used: 0, active: 0 },     // inactive
];

/** Inserts all demonstration data. Expects empty tables. */
function seedDatabase(db) {
  // Categories
  const insertCategory = db.prepare('INSERT INTO categories (slug, name, description) VALUES (?, ?, ?)');
  const categoryIds = {};
  for (const category of categories) {
    const result = insertCategory.run(category.slug, category.name, category.description);
    categoryIds[category.slug] = Number(result.lastInsertRowid);
  }

  // Products + price history
  const insertProduct = db.prepare(
    `INSERT INTO products (category_id, name, description, image, price_bani, stock, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertHistory = db.prepare('INSERT INTO product_price_history (product_id, price_bani, changed_at) VALUES (?, ?, ?)');
  const productIds = {};
  for (const product of products) {
    const currentPrice = product.history[product.history.length - 1][1];
    const created = daysAgo(product.created);
    const result = insertProduct.run(
      categoryIds[product.category], product.name, product.description,
      '/images/products/' + product.image, currentPrice, product.stock, created, created
    );
    const productId = Number(result.lastInsertRowid);
    productIds[product.name] = productId;
    for (const [days, price] of product.history) {
      insertHistory.run(productId, price, daysAgo(days));
    }
  }

  // Users (passwords are hashed with bcrypt, cost factor 10)
  const insertUser = db.prepare('INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)');
  insertUser.run('Paperly Administrator', config.adminEmail, bcrypt.hashSync(config.adminPassword, 10), 'admin');
  const customer = insertUser.run('Andrei Popescu', config.customerEmail, bcrypt.hashSync(config.customerPassword, 10), 'customer');
  const customerId = Number(customer.lastInsertRowid);

  // Discount codes
  const insertCode = db.prepare(
    `INSERT INTO discount_codes (code, type, value, starts_at, expires_at, max_uses, used_count, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const c of discountCodes) {
    insertCode.run(c.code, c.type, c.value, dayOffset(c.starts), dayOffset(c.expires), c.max_uses, c.used, c.active);
  }

  // Two past orders for the demo customer (so "My Orders" is not empty during the presentation)
  const insertOrder = db.prepare(
    `INSERT INTO orders (order_number, user_id, customer_name, phone, email, address, delivery_method, payment_method,
                         subtotal_bani, discount_code, discount_bani, shipping_bani, total_bani, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertItem = db.prepare(
    `INSERT INTO order_items (order_id, product_id, product_name, unit_price_bani, quantity, line_total_bani)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const address = 'Strada Exemplului 12, Bl. A, Ap. 4, Craiova, Dolj, 200585';

  const order1 = insertOrder.run('PAP-DEMO-000001', customerId, 'Andrei Popescu', '0712345678', config.customerEmail, address,
    'courier', 'cash_on_delivery', 7394, null, 0, 1999, 9393, 'Delivered', daysAgo(25), daysAgo(21));
  insertItem.run(Number(order1.lastInsertRowid), productIds['A4 Notebook'], 'A4 Notebook', 2899, 2, 5798);
  insertItem.run(Number(order1.lastInsertRowid), productIds['Blue Ballpoint Pen'], 'Blue Ballpoint Pen', 399, 4, 1596);

  const order2 = insertOrder.run('PAP-DEMO-000002', customerId, 'Andrei Popescu', '0712345678', config.customerEmail, address,
    'locker', 'cash_on_delivery', 4999, 'WELCOME10', 500, 1299, 5798, 'Shipped', daysAgo(3), daysAgo(1));
  insertItem.run(Number(order2.lastInsertRowid), productIds['Daily Planner'], 'Daily Planner', 4999, 1, 4999);
}

module.exports = { seedDatabase };
