// Integration tests: run the real server with a fresh database and call the REST API like the browser does.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startTestServer, createClient } = require('./helpers');

let server;
const ADMIN = ['admin@paperly.test', 'Admin123!'];
const CUSTOMER = ['customer@paperly.test', 'Customer123!'];

const checkoutForm = {
  full_name: 'Maria Ionescu',
  phone: '0722 111 222',
  email: 'maria@example.test',
  address: 'Bulevardul Exemplu 5, Craiova, Dolj',
  delivery_method: 'courier',
  payment_method: 'cash_on_delivery',
};

test.before(async () => { server = await startTestServer(); });
test.after(async () => { await server.close(); });

const client = () => createClient(server.baseUrl);
const productByName = async (name) => (await client().get('/api/products?search=' + encodeURIComponent(name))).data.products.find((p) => p.name === name);

// ---------- Catalog ----------

test('catalog has at least 15 products in 3 categories', async () => {
  const c = client();
  const { data: products } = await c.get('/api/products');
  const { data: categories } = await c.get('/api/categories');
  assert.ok(products.products.length >= 15);
  assert.equal(categories.categories.length, 3);
});

test('search, category filter, price filters and sorting', async () => {
  const c = client();
  const search = (await c.get('/api/products?search=planner')).data.products;
  assert.ok(search.length === 5 && search.every((p) => p.name.toLowerCase().includes('planner')));

  const notebooks = (await c.get('/api/products?category=notebooks')).data.products;
  assert.equal(notebooks.length, 5);
  assert.ok(notebooks.every((p) => p.category_slug === 'notebooks'));

  const range = (await c.get('/api/products?minPrice=10&maxPrice=25')).data.products;
  assert.ok(range.length > 0 && range.every((p) => p.price_bani >= 1000 && p.price_bani <= 2500));

  const asc = (await c.get('/api/products?sort=price_asc')).data.products.map((p) => p.price_bani);
  assert.deepEqual(asc, [...asc].sort((a, b) => a - b));
  const desc = (await c.get('/api/products?sort=price_desc')).data.products.map((p) => p.price_bani);
  assert.deepEqual(desc, [...desc].sort((a, b) => b - a));
  const newest = (await c.get('/api/products?sort=newest')).data.products.map((p) => p.created_at);
  assert.deepEqual(newest, [...newest].sort().reverse());

  assert.equal((await c.get('/api/products?sort=DROP TABLE')).status, 400);
  assert.equal((await c.get('/api/products?minPrice=abc')).status, 400);
});

test('SQL injection attempt in search is treated as plain text', async () => {
  const c = client();
  const res = await c.get("/api/products?search=" + encodeURIComponent("' OR 1=1 --"));
  assert.equal(res.status, 200);
  assert.equal(res.data.products.length, 0);
  assert.ok((await c.get('/api/products')).data.products.length >= 15); // table still intact
});

test('discounted product shows the lowest price of the previous 30 days', async () => {
  const weekly = await productByName('Weekly Planner');
  assert.equal(weekly.price_bani, 4499);
  assert.equal(weekly.previous_price_bani, 5499);
  assert.equal(weekly.discount_percent, 18);
  const a4 = await productByName('A4 Notebook');
  assert.equal(a4.previous_price_bani, null);
});

test('product details and 404 for unknown products', async () => {
  const c = client();
  const res = await c.get('/api/products/1');
  assert.equal(res.status, 200);
  for (const field of ['name', 'description', 'image', 'price_bani', 'stock', 'category_name', 'created_at']) {
    assert.ok(res.data.product[field] !== undefined, field);
  }
  assert.equal((await c.get('/api/products/99999')).status, 404);
  assert.equal((await c.get('/api/products/abc')).status, 404);
});

test('recommendations: same category, current product excluded, available products first', async () => {
  const academic = await productByName('Academic Planner'); // stock 0
  const daily = await productByName('Daily Planner');
  const recs = (await client().get(`/api/products/${daily.id}/recommendations`)).data.products;
  assert.ok(recs.length > 0 && recs.length <= 4);
  assert.ok(recs.every((p) => p.category_slug === 'planners' && p.id !== daily.id));
  const firstOut = recs.findIndex((p) => p.stock === 0);
  if (firstOut !== -1) assert.ok(recs.slice(firstOut).every((p) => p.stock === 0), 'out-of-stock products come last');
  assert.ok(!recs.slice(0, 3).some((p) => p.id === academic.id));
});

// ---------- Authentication and authorization ----------

test('registration creates a customer, hashes the password and ignores a "role" field', async () => {
  const c = client();
  const res = await c.post('/api/auth/register', { full_name: 'Test Hacker', email: 'hacker@example.test', password: 'Password1', role: 'admin' });
  assert.equal(res.status, 201);
  assert.equal(res.data.user.role, 'customer');
  assert.equal((await c.get('/api/auth/me')).data.user.email, 'hacker@example.test');
  assert.equal((await c.get('/api/admin/orders')).status, 403);

  const { db } = require('../database/db');
  const row = db.prepare('SELECT password_hash FROM users WHERE email = ?').get('hacker@example.test');
  assert.notEqual(row.password_hash, 'Password1');
  assert.match(row.password_hash, /^\$2[aby]\$10\$/); // bcrypt hash
});

test('registration validation and duplicate email', async () => {
  const c = client();
  assert.equal((await c.post('/api/auth/register', { full_name: 'A', email: 'bad', password: '123' })).status, 400);
  assert.equal((await c.post('/api/auth/register', { full_name: 'Someone Else', email: 'CUSTOMER@paperly.test', password: 'Password1' })).status, 409);
});

test('login, invalid login and logout', async () => {
  const c = client();
  assert.equal((await c.login('customer@paperly.test', 'wrong-password')).status, 401);
  assert.equal((await c.login('nobody@paperly.test', 'whatever1')).status, 401);
  const ok = await c.login(...CUSTOMER);
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(ok.headers.get('set-cookie'), /SameSite=Lax/i);
  assert.equal((await c.get('/api/auth/me')).data.user.role, 'customer');
  await c.post('/api/auth/logout');
  assert.equal((await c.get('/api/auth/me')).data.user, null);
  assert.equal((await c.get('/api/orders')).status, 401);
});

test('customers and visitors cannot use admin endpoints or the admin page', async () => {
  const visitor = client();
  assert.equal((await visitor.post('/api/products', {})).status, 401);
  assert.equal((await visitor.get('/api/admin/orders')).status, 401);
  const page = await visitor.get('/admin');
  assert.equal(page.status, 302);

  const customer = client();
  await customer.login(...CUSTOMER);
  assert.equal((await customer.post('/api/products', {})).status, 403);
  assert.equal((await customer.put('/api/products/1', {})).status, 403);
  assert.equal((await customer.delete('/api/products/1')).status, 403);
  assert.equal((await customer.get('/api/admin/discount-codes')).status, 403);
  assert.equal((await customer.patch('/api/admin/orders/PAP-DEMO-000001/status', { status: 'Delivered' })).status, 403);
  assert.equal((await customer.get('/admin')).status, 403);

  const admin = client();
  await admin.login(...ADMIN);
  assert.equal((await admin.get('/admin')).status, 200);
});

// ---------- Product management ----------

test('admin creates, edits (price history) and deletes a product', async () => {
  const admin = client();
  await admin.login(...ADMIN);
  const body = { name: 'Test Sketchbook', description: 'A sketchbook used by the automated tests.', category_id: 1, price_bani: 3000, stock: 10, image: '/images/products/default-notebooks.svg' };

  const invalid = await admin.post('/api/products', { ...body, price_bani: -5, stock: 1.5, image: 'javascript:alert(1)' });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.data.details.length, 3);

  const created = await admin.post('/api/products', body);
  assert.equal(created.status, 201);
  const id = created.data.product.id;
  assert.equal((await admin.post('/api/products', body)).status, 409); // duplicate name

  const updated = await admin.put(`/api/products/${id}`, { ...body, price_bani: 2400, stock: 7 });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.product.stock, 7);
  // the price went down from 30.00 to 24.00 -> shown as a 20% discount
  assert.equal(updated.data.product.previous_price_bani, 3000);
  assert.equal(updated.data.product.discount_percent, 20);

  assert.equal((await admin.delete(`/api/products/${id}`)).status, 204);
  assert.equal((await admin.get(`/api/products/${id}`)).status, 404);
  assert.equal((await admin.delete(`/api/products/${id}`)).status, 404);
});

test('admin image upload accepts real images only', async () => {
  const admin = client();
  await admin.login(...ADMIN);
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c50000000049454e44ae426082', 'hex');
  const good = new FormData();
  good.append('image', new Blob([png], { type: 'image/png' }), 'pixel.png');
  const res = await admin.post('/api/admin/uploads', good);
  assert.equal(res.status, 201);
  assert.match(res.data.image, /^\/uploads\/.+\.png$/);
  assert.equal((await admin.get(res.data.image)).status, 200);

  const bad = new FormData();
  bad.append('image', new Blob(['<svg onload="alert(1)"></svg>'], { type: 'image/png' }), 'evil.png');
  assert.equal((await admin.post('/api/admin/uploads', bad)).status, 400);
});

// ---------- Cart, checkout, stock ----------

test('quote calculates totals on the server and reports stock problems', async () => {
  const c = client();
  const a4 = await productByName('A4 Notebook');
  const pen = await productByName('Fountain Pen'); // stock 3
  const quote = (await c.post('/api/orders/quote', { items: [{ product_id: a4.id, quantity: 2 }, { product_id: a4.id, quantity: 1 }] })).data;
  assert.equal(quote.lines.length, 1); // duplicates merged
  assert.equal(quote.subtotal_bani, 3 * a4.price_bani);
  assert.equal(quote.total_bani, 3 * a4.price_bani);

  const tooMany = (await c.post('/api/orders/quote', { items: [{ product_id: pen.id, quantity: 4 }] })).data;
  assert.equal(tooMany.problems.length, 1);

  assert.equal((await c.post('/api/orders/quote', { items: [] })).status, 400);
  assert.equal((await c.post('/api/orders/quote', { items: [{ product_id: a4.id, quantity: 0 }] })).status, 400);
  assert.equal((await c.post('/api/orders/quote', { items: [{ product_id: a4.id, quantity: -2 }] })).status, 400);
  assert.equal((await c.post('/api/orders/quote', { items: [{ product_id: a4.id, quantity: 'abc' }] })).status, 400);
});

test('checkout requires login and validates the form', async () => {
  const visitor = client();
  assert.equal((await visitor.post('/api/orders', { ...checkoutForm, items: [{ product_id: 1, quantity: 1 }] })).status, 401);

  const c = client();
  await c.login(...CUSTOMER);
  const res = await c.post('/api/orders', { items: [{ product_id: 1, quantity: 1 }], full_name: '', phone: '12', email: 'x', address: 'short', delivery_method: 'drone', payment_method: 'bitcoin' });
  assert.equal(res.status, 400);
  assert.equal(res.data.details.length, 6);
});

test('successful checkout saves the order, items, totals and decreases stock', async () => {
  const c = client();
  await c.login(...CUSTOMER);
  const notebook = await productByName('Graph Notebook');
  const pencil = await productByName('HB Pencil');

  const res = await c.post('/api/orders', { ...checkoutForm, items: [{ product_id: notebook.id, quantity: 2 }, { product_id: pencil.id, quantity: 3 }] });
  assert.equal(res.status, 201);
  const order = res.data.order;
  assert.match(order.order_number, /^PAP-\d{8}-[0-9A-F]{6}$/);
  assert.equal(order.status, 'New');
  assert.equal(order.items.length, 2);
  const subtotal = 2 * notebook.price_bani + 3 * pencil.price_bani;
  assert.equal(order.subtotal_bani, subtotal);
  assert.equal(order.shipping_bani, 1999);
  assert.equal(order.total_bani, subtotal + 1999);

  assert.equal((await productByName('Graph Notebook')).stock, notebook.stock - 2);
  assert.equal((await productByName('HB Pencil')).stock, pencil.stock - 3);

  // appears in "My orders" and can be opened by its owner
  const mine = (await c.get('/api/orders')).data.orders;
  assert.ok(mine.some((o) => o.order_number === order.order_number));
  assert.equal((await c.get('/api/orders/' + order.order_number)).status, 200);
});

test('free delivery from 250 RON', async () => {
  const c = client();
  await c.login(...CUSTOMER);
  const planner = await productByName('Personal Planner'); // 69.99
  const quote = (await c.post('/api/orders/quote', { items: [{ product_id: planner.id, quantity: 4 }], delivery_method: 'locker' })).data;
  assert.equal(quote.shipping_bani, 0);
});

test('out-of-stock products and quantities above stock cannot be ordered (nothing is saved)', async () => {
  const c = client();
  await c.login(...CUSTOMER);
  const academic = await productByName('Academic Planner'); // stock 0
  const pen = await productByName('Fountain Pen');           // stock 3
  const a5 = await productByName('A5 Notebook');
  const ordersBefore = (await c.get('/api/orders')).data.orders.length;

  const out = await c.post('/api/orders', { ...checkoutForm, items: [{ product_id: academic.id, quantity: 1 }] });
  assert.equal(out.status, 409);

  // one valid line + one invalid line: the transaction must not save anything
  const mixed = await c.post('/api/orders', { ...checkoutForm, items: [{ product_id: a5.id, quantity: 1 }, { product_id: pen.id, quantity: 10 }] });
  assert.equal(mixed.status, 409);
  assert.equal((await productByName('A5 Notebook')).stock, a5.stock);
  assert.equal((await c.get('/api/orders')).data.orders.length, ordersBefore);

  // buying the exact remaining stock works, then the product is out of stock
  const exact = await c.post('/api/orders', { ...checkoutForm, items: [{ product_id: pen.id, quantity: 3 }] });
  assert.equal(exact.status, 201);
  assert.equal((await productByName('Fountain Pen')).stock, 0);
  assert.equal((await c.post('/api/orders', { ...checkoutForm, items: [{ product_id: pen.id, quantity: 1 }] })).status, 409);
});

test('customers can only see their own orders', async () => {
  const other = client();
  await other.post('/api/auth/register', { full_name: 'Other Customer', email: 'other@example.test', password: 'Password1' });
  assert.equal((await other.get('/api/orders')).data.orders.length, 0);
  assert.equal((await other.get('/api/orders/PAP-DEMO-000001')).status, 404);

  const admin = client();
  await admin.login(...ADMIN);
  assert.equal((await admin.get('/api/orders/PAP-DEMO-000001')).status, 200);
});

// ---------- Order status ----------

test('admin sees all orders and changes the status; the customer sees the new status', async () => {
  const admin = client();
  await admin.login(...ADMIN);
  const all = (await admin.get('/api/admin/orders')).data.orders;
  assert.ok(all.length >= 2);

  assert.equal((await admin.patch('/api/admin/orders/PAP-DEMO-000002/status', { status: 'Lost' })).status, 400);
  assert.equal((await admin.patch('/api/admin/orders/NOPE/status', { status: 'Shipped' })).status, 404);
  const res = await admin.patch('/api/admin/orders/PAP-DEMO-000002/status', { status: 'Delivered' });
  assert.equal(res.status, 200);
  assert.equal(res.data.order.status, 'Delivered');

  const customer = client();
  await customer.login(...CUSTOMER);
  const order = (await customer.get('/api/orders/PAP-DEMO-000002')).data.order;
  assert.equal(order.status, 'Delivered');
});

// ---------- Discount codes ----------

test('discount codes: percentage, fixed, expired, inactive, invalid, used up', async () => {
  const c = client();
  const a4 = await productByName('A4 Notebook'); // 28.99
  const items = [{ product_id: a4.id, quantity: 2 }]; // 57.98
  const quote = async (code) => (await c.post('/api/orders/quote', { items, discount_code: code })).data;

  assert.equal((await quote('WELCOME10')).discount_bani, 580);   // 10% of 57.98 = 5.798 -> 5.80
  assert.equal((await quote('welcome10')).discount_code, 'WELCOME10'); // case-insensitive
  assert.equal((await quote('PAPER20')).discount_bani, 2000);
  assert.match((await quote('SUMMER15')).discount_error, /expired/);
  assert.match((await quote('PAUSED25')).discount_error, /not active/);
  assert.match((await quote('LIMITED5')).discount_error, /usage limit/);
  assert.match((await quote('DOESNOTEXIST')).discount_error, /does not exist/);
  assert.equal((await quote('SUMMER15')).discount_bani, 0);
});

test('discount code usage limit is enforced and counted when an order is placed', async () => {
  const admin = client();
  await admin.login(...ADMIN);
  const today = new Date().toISOString().slice(0, 10);
  const created = await admin.post('/api/admin/discount-codes', { code: 'ONCE', type: 'fixed', value: 500, starts_at: today, expires_at: today, max_uses: 1, is_active: true });
  assert.equal(created.status, 201);
  assert.equal((await admin.post('/api/admin/discount-codes', { code: 'once', type: 'fixed', value: 500, starts_at: today, expires_at: today, max_uses: 1, is_active: true })).status, 409);
  assert.equal((await admin.post('/api/admin/discount-codes', { code: 'BAD', type: 'percent', value: 150, starts_at: today, expires_at: '2020-01-01' })).status, 400);

  const customer = client();
  await customer.login(...CUSTOMER);
  const ruled = await productByName('Ruled Notebook');
  const first = await customer.post('/api/orders', { ...checkoutForm, discount_code: 'ONCE', items: [{ product_id: ruled.id, quantity: 1 }] });
  assert.equal(first.status, 201);
  assert.equal(first.data.order.discount_bani, 500);
  assert.equal(first.data.order.total_bani, ruled.price_bani - 500 + 1999);

  const second = await customer.post('/api/orders', { ...checkoutForm, discount_code: 'ONCE', items: [{ product_id: ruled.id, quantity: 1 }] });
  assert.equal(second.status, 400);
  assert.match(second.data.error, /usage limit/);

  const codes = (await admin.get('/api/admin/discount-codes')).data.discount_codes;
  assert.equal(codes.find((c) => c.code === 'ONCE').used_count, 1);

  // deactivate -> rejected
  const welcome = codes.find((c) => c.code === 'WELCOME10');
  await admin.put(`/api/admin/discount-codes/${welcome.id}`, { ...welcome, is_active: false });
  const rejected = await customer.post('/api/orders', { ...checkoutForm, discount_code: 'WELCOME10', items: [{ product_id: ruled.id, quantity: 1 }] });
  assert.equal(rejected.status, 400);
});

// ---------- JSON import ----------

async function upload(c, fileName, content) {
  const form = new FormData();
  form.append('file', new Blob([content], { type: 'application/json' }), fileName);
  return c.post('/api/admin/import', form);
}

test('JSON import: valid example file is imported', async () => {
  const admin = client();
  await admin.login(...ADMIN);
  const content = fs.readFileSync(path.join(__dirname, '..', 'public', 'samples', 'sample-products-import.json'), 'utf8');
  const res = await upload(admin, 'sample.json', content);
  assert.equal(res.status, 201);
  assert.equal(res.data.imported, 5);
  assert.equal(res.data.skipped, 0);
  const kraft = await productByName('Kraft Notebook');
  assert.equal(kraft.price_bani, 2150);
  assert.equal(kraft.category_slug, 'notebooks');

  // importing the same file again: everything is a duplicate
  const again = await upload(admin, 'sample.json', content);
  assert.equal(again.data.imported, 0);
  assert.ok(again.data.results.every((r) => r.errors.some((e) => e.startsWith('Duplicate'))));
});

test('JSON import: invalid entries are reported with clear messages', async () => {
  const admin = client();
  await admin.login(...ADMIN);
  const content = fs.readFileSync(path.join(__dirname, '..', 'public', 'samples', 'sample-products-import-with-errors.json'), 'utf8');
  const res = await upload(admin, 'errors.json', content);
  assert.equal(res.data.total, 7);
  assert.equal(res.data.imported, 1); // only "Sticky Notes Pack"
  const errorsOf = (index) => res.data.results.find((r) => r.index === index).errors.join(' ');
  assert.match(errorsOf(2), /already exists/);
  assert.match(errorsOf(3), /Unknown category/);
  assert.match(errorsOf(4), /Invalid price/);
  assert.match(errorsOf(4), /Invalid stock/);
  assert.match(errorsOf(5), /Missing required field "name"/);
  assert.match(errorsOf(6), /more than once/);
  assert.match(errorsOf(7), /Invalid price/);
});

test('JSON import: broken files and permissions', async () => {
  const admin = client();
  await admin.login(...ADMIN);
  assert.equal((await upload(admin, 'broken.json', '{ not json')).status, 400);
  assert.equal((await upload(admin, 'object.json', '{"hello": 1}')).status, 400);
  assert.equal((await upload(admin, 'empty.json', '[]')).status, 400);
  assert.equal((await upload(admin, 'list.txt', '[]')).status, 400);

  const customer = client();
  await customer.login(...CUSTOMER);
  assert.equal((await upload(customer, 'sample.json', '[]')).status, 403);
});

// ---------- Misc ----------

test('API documentation and security headers', async () => {
  const c = client();
  const spec = await c.get('/api/openapi.json');
  assert.equal(spec.status, 200);
  assert.equal(spec.data.openapi, '3.0.3');
  assert.equal((await c.get('/api-docs/')).status, 200);
  const home = await c.get('/');
  assert.match(home.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await c.get('/api/unknown')).status, 404);
  assert.equal((await c.get('/does-not-exist.html')).status, 404);
});
