# Paperly — Code Explanation

This document explains how Paperly works, file by file and feature by feature, using the real file and function names. Read it together with the source code in Visual Studio Code.

---

## 1. Project overview

Paperly is an online stationery store. It is a classic **client–server web application**:

- The **browser** (frontend) shows HTML pages and runs small JavaScript files that call the server.
- The **server** (backend, Node.js + Express) receives HTTP requests, checks permissions, validates data, reads and writes the **SQLite database** and answers with **JSON**.

```
Browser (HTML + CSS + JS)  ──HTTP/JSON──►  Express server (routes → lib)  ──SQL──►  SQLite file (data/paperly.db)
```

The frontend never talks to the database directly. Everything important (prices, totals, stock, permissions) is decided on the server.

## 2. Technology stack and why

| Technology | Why it was chosen |
| --- | --- |
| **HTML5 / CSS3 / Vanilla JavaScript** | Required by the project. No framework means every line runs in the browser as written, which makes it easy to explain. |
| **Node.js** | Runs JavaScript on the server, so the whole project uses one language. It is fast for I/O work such as handling HTTP requests and has a huge package ecosystem (npm). |
| **Express.js** | A small, popular web framework for Node.js. It gives us *routing* (`router.get('/products', ...)`), *middleware* (functions that run before routes, e.g. authentication) and easy JSON responses. |
| **SQLite** (built-in `node:sqlite`) | A real relational SQL database stored in one file. It needs no separate database server, which is ideal for a small shop and simple to deploy. Node.js includes the SQLite module, so nothing native has to be compiled. |
| **bcryptjs** | Implements bcrypt, a slow, salted password-hashing algorithm designed for passwords. |
| **helmet** | Adds HTTP security headers, especially a Content Security Policy against XSS. |
| **multer** | Reads `multipart/form-data` uploads (the JSON import file and product images). |
| **swagger-ui-express** | Shows the OpenAPI documentation as an interactive web page at `/api-docs`. |
| **node:test** | The test runner built into Node.js, so no test framework is needed. |

## 3. Architecture and responsibilities

| Part | Responsibility |
| --- | --- |
| `public/*.html` | Page structure (homepage, catalog, product, cart, checkout, orders, login, legal pages). |
| `public/js/*.js` | Page behaviour: fetch data from the API, render it, handle buttons and forms, store the cart. |
| `server.js` | Creates the Express app, adds security and parsing middleware, mounts routes, serves static files, handles errors. |
| `middleware/auth.js` | Sessions, "who is logged in", and role checks. |
| `routes/*.js` | The REST API endpoints. They read the request, call `lib/` functions and send JSON. |
| `lib/*.js` | Business rules: price history, discounts, orders, import, validation. |
| `database/*` | Schema, connection, transactions, demo data. |

**Rule used everywhere:** the frontend validates for a better user experience, and the server validates again, because anyone can send requests directly to the API and skip the browser checks.

## 4. Folder structure and important files

| File | Purpose |
| --- | --- |
| `server.js` | Entry point. Initialises an empty database, configures `helmet`, `express.json()`, `loadUser`, mounts `/api/...` routes, Swagger at `/api-docs`, protects `/admin`, serves `public/` and uploads, and contains the **error handler**. |
| `config.js` | Loads `.env` with `process.loadEnvFile()` and exports settings (`port`, `isProduction`, `dataDir`, demo passwords, `sessionDays`). |
| `database/schema.sql` | All `CREATE TABLE` statements with keys and constraints. |
| `database/db.js` | Opens the database, enables foreign keys, exports `db`, `transaction()`, `isInitialized()`, `createSchema()`, `dropAllTables()`. |
| `database/seed.js` | `seedDatabase(db)` inserts categories, 15 products, price history, users (bcrypt hashes), discount codes, demo orders. |
| `database/init.js` | `npm run db:init`: drop tables → create schema → seed. |
| `middleware/auth.js` | `parseCookies`, `hashToken`, `startSession`, `endSession`, `loadUser`, `requireAuth`, `requireAdmin`, `requireAdminPage`, `deleteExpiredSessions`. |
| `routes/auth.js` | `/api/auth/register`, `/login`, `/logout`, `/me`, password rules, login attempt limit. |
| `routes/products.js` | `/api/categories`, `/api/products` (list, filters), `/api/products/:id`, `/recommendations`, create/update/delete for admins. |
| `routes/orders.js` | `/api/orders/options`, `/quote`, place order, my orders, order details (owner or admin). |
| `routes/admin.js` | Admin stats, all orders, status change, discount code CRUD, JSON import, image upload. |
| `lib/validation.js` | Helpers: `cleanText`, `toInteger`, `ronToBani`, `isValidEmail`, `isValidPhone`, `isValidDate`, `isValidImagePath`. |
| `lib/product-validation.js` | `validateProduct(body)` for create/update. |
| `lib/products.js` | `findProducts(filters)`, `findProductById`, `findRecommendations`, `attachPricing`. |
| `lib/pricing.js` | `lowestPriceBeforeCurrent(history)`, `getDiscountInfo(currentPrice, history)`: the 30-day rule. |
| `lib/discounts.js` | `getCodeProblem(code)`, `calculateDiscount(code, subtotal)`. |
| `lib/orders.js` | `normalizeItems`, `priceOrder`, `validateCustomer`, `generateOrderNumber`, `createOrder`, `getOrderByNumber`, `getOrdersForUser`. |
| `lib/importer.js` | `parseImportFile(text)`, `importProducts(list)`. |
| `lib/http-error.js` | `HttpError` class: an error with an HTTP status code. |
| `public/js/common.js` | Shared frontend code: `escapeHtml`, `formatPrice`, `api`, cart functions, `productCardHtml`, header/footer, cookie consent. |
| `public/js/*.js` | One script per page: `home.js`, `catalog.js`, `product.js`, `cart.js`, `checkout.js`, `order.js`, `my-orders.js`, `auth.js`, `admin.js`. |
| `views/admin.html` | Admin panel HTML. Outside `public/`, so it can only be reached through the protected `/admin` route. |
| `docs/openapi.json` | API specification shown by Swagger UI. |
| `scripts/generate-images.js` | Draws the original product SVG illustrations and the logo. |
| `tests/` | `pricing.test.js`, `discounts.test.js` (unit), `api.test.js` (integration), `helpers.js`. |

## 5. Database

### 5.1 Tables

| Table | Content | Primary key | Foreign keys |
| --- | --- | --- | --- |
| `users` | name, email (unique), `password_hash`, `role` (`customer`/`admin`) | `id` | — |
| `sessions` | `token_hash`, `user_id`, `expires_at` | `token_hash` | `user_id → users.id` (ON DELETE CASCADE) |
| `categories` | `slug`, `name`, description | `id` | — |
| `products` | name (unique), description, image, `price_bani`, `stock`, `created_at`, `updated_at` | `id` | `category_id → categories.id` |
| `product_price_history` | every price a product has had, `changed_at` | `id` | `product_id → products.id` (CASCADE) |
| `discount_codes` | code, type, value, dates, `max_uses`, `used_count`, `is_active` | `id` | — |
| `orders` | order number, customer data, delivery/payment, subtotal, discount, shipping, total, status | `id` | `user_id → users.id` |
| `order_items` | product name, unit price, quantity, line total | `id` | `order_id → orders.id` (CASCADE), `product_id → products.id` (ON DELETE SET NULL) |

### 5.2 Relationships

- A **category has many products** (1:N).
- A **user has many orders** (1:N) and many sessions.
- An **order has many order items** (1:N); each item refers to one product. Orders and products have a **many-to-many** relationship through `order_items`.
- A **product has many price history rows** (1:N).

### 5.3 Design decisions

- **Money is stored as INTEGER bani** (`1999` = 19.99 RON). Decimal numbers in floating point are imprecise (`0.1 + 0.2 = 0.30000000000000004`), so integers avoid rounding errors.
- **Order items copy the product name and price.** If a product is renamed, repriced or deleted later, old orders still show what the customer actually bought and paid. When a product is deleted, `product_id` becomes `NULL` (`ON DELETE SET NULL`), but the name and price stay.
- **Constraints** protect the data even if code has a bug: `CHECK (stock >= 0)`, `CHECK (price_bani > 0)`, `CHECK (role IN ('customer','admin'))`, `CHECK (status IN (...))`, `UNIQUE` emails, product names, codes and order numbers.
- `PRAGMA foreign_keys = ON` in `database/db.js`, because SQLite enforces foreign keys only when this is enabled.

## 6. Authentication (login)

1. **Register** (`routes/auth.js`, `POST /api/auth/register`): the server validates name, email and password (`isStrongPassword`: 8–72 characters, a letter and a digit), checks the email is not used, hashes the password with `bcrypt.hash(password, 10)` and inserts the user **always with role `'customer'`**, ignoring any `role` field sent by the browser.
2. **Login** (`POST /api/auth/login`): find the user by email and compare with `bcrypt.compare(password, user.password_hash)`. Wrong email and wrong password give the **same message** ("Incorrect email or password"), so attackers cannot find out which emails exist. After 10 failed attempts from the same IP in 15 minutes, login is blocked (`tooManyAttempts`).
3. On success, `startSession(res, userId)` (in `middleware/auth.js`) creates a session.
4. **Logout** (`POST /api/auth/logout`) calls `endSession`, which deletes the session row and clears the cookie.

### Password hashing

bcrypt turns a password into a hash like `$2b$10$...`. It is **one-way** (cannot be reversed), uses a **random salt** (two equal passwords get different hashes) and is **slow on purpose** (cost factor 10 = 2¹⁰ rounds), which makes guessing millions of passwords expensive. The plain password is never stored.

## 7. Session management

`startSession` generates a random token with `crypto.randomBytes(32)` (256 bits) and:

- sends it to the browser in the cookie **`paperly_session`** with `HttpOnly` (JavaScript cannot read it, so XSS cannot steal it), `SameSite=Lax` (not sent with cross-site POST requests, which protects against CSRF), `Secure` in production (only over HTTPS) and `Max-Age` 7 days;
- stores **only the SHA-256 hash** of the token in the `sessions` table (`hashToken`), with an expiry date. If the database leaked, the stored hashes could not be used as cookies.

On **every request** the middleware `loadUser` reads the cookie (`parseCookies`), hashes it and runs:

```sql
SELECT u.id, u.full_name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
WHERE s.token_hash = ? AND s.expires_at > datetime('now')
```

The result is put in `req.user` (or `null`). Expired sessions are deleted every hour (`deleteExpiredSessions`). Sessions live in the database, so users stay logged in even when the server restarts.

## 8. Authorization and roles

There are two roles: `customer` and `admin`. Checks happen **on the server**, in middleware:

- `requireAuth` → `401 Unauthorized` if nobody is logged in (used for checkout and orders).
- `requireAdmin` → `401` if not logged in, `403 Forbidden` if logged in but not an admin. It protects product create/update/delete and **every** `/api/admin/...` route (`app.use('/api/admin', requireAdmin, ...)` in `server.js`).
- `requireAdminPage` protects the HTML page `/admin`: visitors are redirected to the login page and customers get the 403 page. The file is in `views/`, not `public/`, so it cannot be downloaded directly.
- **Private orders:** `GET /api/orders` only selects `WHERE user_id = req.user.id`. `GET /api/orders/:orderNumber` returns the order only if `order.user_id === req.user.id` or the user is an admin. Otherwise it answers **404**, so a customer cannot even learn that another order number exists.

Hiding the "Admin panel" link in the header is only for convenience. The real protection is on the server.

## 9. Shopping cart

The cart is stored in the browser's **localStorage** under `paperly_cart` as `[{ productId, quantity }]` (functions in `public/js/common.js`: `getCart`, `saveCart`, `addToCart`, `setCartQuantity`, `removeFromCart`, `clearCart`). This keeps the cart across pages and works for guests.

- It stores **only ids and quantities, never prices**. Changing localStorage by hand cannot change what you pay.
- `addToCart(productId, quantity, stock)` never goes above the stock (or 99). It returns how many were actually added, and the toast message explains when the limit is reached.
- The cart page (`cart.js`) sends the cart to **`POST /api/orders/quote`**, which calculates every line, the subtotal and the total from **database prices** (`priceOrder` in `lib/orders.js`). If a product was deleted or the stock went down, `renderCart` fixes the stored cart and shows a message.
- The + button is disabled at the stock limit, − at 1, and *Remove* deletes the line.

## 10. Checkout and order creation

1. `checkout.html` requires login (redirects to `/login.html?next=/checkout.html`).
2. Delivery and payment options come from `GET /api/orders/options`, so the fees shown are the real ones.
3. Every change (delivery method, discount code) asks `/api/orders/quote` again, so the summary is always the server's calculation.
4. *Place order* sends `POST /api/orders` with the items and form fields. The server:
   - `validateCustomer(body)`: name 3–100 characters, phone 10–15 digits, valid email, address 10–300 characters, known delivery and payment method. Errors come back as `400` with a list.
   - `createOrder(userId, body)` runs everything in **one transaction** (next section).
5. Only after the server answers `201 Created` does `checkout.js` call `clearCart()` and redirect to `order.html?number=...&new=1`. That page shows the order number and the full summary. If the order fails, the cart is kept.

Order numbers come from `generateOrderNumber()`: `PAP-` + date + 6 random hexadecimal characters, e.g. `PAP-20261220-4F9A1C`. The column is `UNIQUE`, and the code checks for collisions.

**Totals:** `subtotal = Σ unit price × quantity`; `discount` from the code; `shipping` = 19.99 (courier) or 12.99 (locker), **0 if subtotal − discount ≥ 250 RON**; `total = subtotal − discount + shipping`. VAT (21%) is already included in prices; the VAT part is shown as `total − total / 1.21`.

## 11. Database transactions and stock management

`transaction(work)` in `database/db.js`:

```js
db.exec('BEGIN IMMEDIATE');
try { const result = work(); db.exec('COMMIT'); return result; }
catch (error) { db.exec('ROLLBACK'); throw error; }
```

A transaction means **"all or nothing"**. Inside `createOrder`:

1. `priceOrder(...)` re-reads every product. If one is missing, out of stock or below the requested quantity, it throws **409 Conflict**.
2. If there is a discount code: `UPDATE discount_codes SET used_count = used_count + 1 WHERE id = ? AND (max_uses IS NULL OR used_count < max_uses)`. If no row changed, the limit was reached and it throws.
3. `INSERT INTO orders ...` and one `INSERT INTO order_items ...` per line.
4. `UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?`. The `AND stock >= ?` condition makes the database itself refuse to go below zero. If `changes === 0`, it throws.

If anything throws, **ROLLBACK** undoes the order, the items, the stock changes and the code usage together. Without a transaction we could end up with an order whose stock was never reduced, or stock reduced for an order that does not exist. `BEGIN IMMEDIATE` also takes the write lock at the start, so two simultaneous orders cannot both buy the last item. The test *"out-of-stock products and quantities above stock cannot be ordered (nothing is saved)"* checks this rollback.

## 12. Product management (admin)

In `views/admin.html` + `public/js/admin.js`, *Products* tab:

- **Add / edit:** the form sends `POST /api/products` or `PUT /api/products/:id`. The price is typed in RON and converted to bani with `ronInputToBani`. The server runs `validateProduct` (name, description, existing category, price 0.01–100,000 RON, whole stock 0–100,000, image path) and rejects duplicate names with `409`.
- **Price changes:** on `PUT`, if `price_bani` changed, a new row goes into `product_price_history`.
- **Images:** choosing a file uploads it immediately to `POST /api/admin/uploads`. `detectImageType` checks the **first bytes of the file** (PNG/JPEG/WebP signatures), not just the name. SVG and HTML are refused because they could contain scripts. The file gets a random name and is saved in `DATA_DIR/uploads`, served at `/uploads/...`. Without an upload, a default image for the category is used.
- **Stock** is edited in the same form; it also decreases automatically with orders.
- **Delete:** `DELETE /api/products/:id`; existing orders keep their copies (see 5.3).

*Orders* tab: `GET /api/admin/orders` lists all orders (with a status filter). *Details* shows customer, delivery and items. The status dropdown calls `PATCH /api/admin/orders/:orderNumber/status` with one of `New, Confirmed, Shipped, Delivered, Cancelled` (validated on the server, also by a `CHECK` constraint). The customer sees the new status in *My orders*.

## 13. Search, filtering and sorting

`GET /api/products?search=&category=&minPrice=&maxPrice=&sort=` → `findProducts(filters)` in `lib/products.js` builds the SQL from **fixed pieces** plus `?` placeholders:

```js
if (filters.search) { conditions.push('p.name LIKE ?'); params.push('%' + filters.search + '%'); }
if (filters.category) { conditions.push('c.slug = ?'); params.push(filters.category); }
...
sql += ' ORDER BY ' + (SORT_OPTIONS[filters.sort] || SORT_OPTIONS.name);
```

- The user's text only ever goes into `params`, never into the SQL string.
- `sort` is looked up in the whitelist `SORT_OPTIONS` (`newest`, `price_asc`, `price_desc`, `name`); anything else returns `400`.
- Prices are converted from RON to bani with `ronToBani`.
- In the browser (`catalog.js`), the filters are kept in the URL (`?category=notebooks&sort=price_asc`), so links can be shared and the Back button works (`history.pushState` + `popstate`).

## 14. Price history and discounts (30-day rule)

The professor requires (as the EU Omnibus Directive does) that the **crossed-out "previous price" is the lowest price of the 30 days before the price reduction**.

- Every price is stored in `product_price_history` (at creation and on every change).
- `attachPricing(products)` loads the history of all listed products in **one query** and calls `getDiscountInfo(currentPrice, history)` for each.
- `lowestPriceBeforeCurrent(history)` (in `lib/pricing.js`):
  1. The current price started at `currentStart` (last history row). The window is `[currentStart − 30 days, currentStart)`.
  2. Every older price was active from its `changed_at` until the next row's `changed_at`. If that period **overlaps the window**, the price counts.
  3. Return the minimum of those prices.
- `getDiscountInfo`: if the current price is **lower** than that minimum → `previous_price_bani = minimum` and `discount_percent = round((min − current) / min × 100)`. Otherwise there is no discount (e.g. a price increase, or a "fake" discount where the price was raised and then lowered back).

Example (*Weekly Planner*): 64.99 (90 days ago) → 54.99 (20 days ago) → 59.99 (12 days ago) → **44.99** (3 days ago). The 30-day window before the reduction contains 64.99, 54.99 and 59.99, so the shop shows 44.99 with **54.99 crossed out (−18%)**, not 64.99. This is covered by unit tests in `tests/pricing.test.js`.

## 15. REST API (A3)

REST means resources (products, orders) are addressed by URLs and manipulated with HTTP methods: **GET** read, **POST** create, **PUT** replace/update, **PATCH** partial update, **DELETE** remove. Answers are JSON with meaningful status codes:

| Code | Meaning in Paperly |
| --- | --- |
| 200 OK / 201 Created / 204 No Content | success / something was created / deleted |
| 400 Bad Request | validation error (response contains `error` and a `details` list) |
| 401 Unauthorized | not logged in |
| 403 Forbidden | logged in but not allowed (customer on admin endpoint) |
| 404 Not Found | product/order does not exist (or is not yours) |
| 409 Conflict | duplicate name/code or not enough stock |
| 429 Too Many Requests | too many failed logins |

Route handlers can simply `throw new HttpError(400, 'message', details)`. Express 5 forwards thrown errors to the **error handler** at the end of `server.js`, which converts them to JSON. Unexpected errors become `500 Internal server error` without internal details.

Documentation: the specification is written in `scripts/openapi-source.js`, saved as `docs/openapi.json`, served at `/api/openapi.json` and shown interactively at **`/api-docs`** (Swagger UI, with "Try it out").

## 16. Product recommendation algorithm (A6)

`findRecommendations(product, limit = 4)` in `lib/products.js`:

```sql
SELECT ... FROM products p JOIN categories c ON c.id = p.category_id
WHERE p.category_id = ? AND p.id <> ?               -- same category, not the current product
ORDER BY (p.stock > 0) DESC,                        -- products in stock first
         ABS(p.price_bani - ?) ASC,                 -- then the most similar price
         p.name ASC
LIMIT 4
```

`(p.stock > 0)` is 1 for available and 0 for unavailable products, so sorting it descending puts available products first. Endpoint: `GET /api/products/:id/recommendations`; shown under "You may also like" on `product.html` (`loadRecommendations` in `product.js`). The algorithm is simple, explainable and needs no AI.

## 17. Discount codes (A8)

Table `discount_codes`: `type` = `percent` (value 1–100) or `fixed` (value in bani), `starts_at` and `expires_at` (dates, inclusive), `max_uses` (`NULL` = unlimited), `used_count`, `is_active`.

- **Validation** (`getCodeProblem(code)` in `lib/discounts.js`), in this order: does not exist → not active → not valid yet → expired → usage limit reached. Each case has a clear message.
- **Calculation** (`calculateDiscount`): percent → `round(subtotal × value / 100)`; fixed → `value`. Both are limited to the subtotal, so the total can never be negative.
- **Security:** the browser sends only the code text. The server looks it up (case-insensitive thanks to `COLLATE NOCASE`), validates it and calculates the amount in `priceOrder`. In `createOrder` the usage counter is increased inside the transaction with the `used_count < max_uses` condition, so a code with one use left cannot be used twice at the same time.
- **Admin management** (*Discount codes* tab → `/api/admin/discount-codes`): create, edit, activate/deactivate, delete; the table shows usage `3 / 100` and a status (Valid, Scheduled, Expired, Used up, Inactive). `validateDiscountCode` checks the format, value range, real dates, expiry ≥ start and positive `max_uses`. Admins cannot edit `used_count`.
- Orders keep the **code text** and the **discount amount**, so history stays correct even if the code is deleted.

## 18. JSON catalog import (A11)

Admin *Import products (JSON)* tab → `POST /api/admin/import` (multipart field `file`, max 1 MB, `.json` only).

1. **Upload:** `multer` keeps the file in memory (`jsonUpload.single('file')`).
2. **Parsing:** `parseImportFile(text)` uses `JSON.parse` inside `try/catch`. Invalid JSON gives `400` with the parser message. It accepts an array or `{ "products": [...] }`, refuses empty lists and lists over 500 entries.
3. **Validation per entry** (`importProducts(list)`):
   - required fields `name`, `category`, `description`, `price`, `stock`;
   - name 2–100 and description 10–2000 characters;
   - **price**: a positive RON amount with at most 2 decimals (`ronToBani`), max 100,000;
   - **stock**: a whole number 0–100,000;
   - **category** must exist (slug or name, case-insensitive), otherwise the allowed slugs are listed;
   - optional `image` must be a local image path;
   - **duplicates**: the name already exists in the database, or appears earlier in the same file (case-insensitive).
4. **Insertion:** all valid products are inserted in **one transaction**, each with its first price history row. Invalid entries are skipped; the import does not stop at the first error.
5. **Summary:** `{ total, imported, skipped, results: [{ index, name, status, errors }] }`, displayed in the admin panel with an understandable message per entry.

Demo files: `public/samples/sample-products-import.json` (5 valid) and `sample-products-import-with-errors.json` (shows each rule: duplicate in the catalog, unknown category, negative price and decimal stock, missing name, duplicate in the file, text price).

## 19. Security mechanisms (summary)

| Threat | Protection | Where |
| --- | --- | --- |
| **SQL injection** | Only parameterized queries (`db.prepare('... WHERE id = ?').get(id)`); dynamic parts come from whitelists (`SORT_OPTIONS`) | all `routes/`, `lib/` |
| **XSS** | `escapeHtml()` on every value inserted with `innerHTML` (or `textContent`); Content Security Policy `script-src 'self'` (inline/injected scripts are blocked); no SVG/HTML uploads; image paths validated (`isValidImagePath`) | `public/js/common.js`, `server.js`, `routes/admin.js` |
| Password theft | bcrypt hashes, never plain text | `routes/auth.js`, `database/seed.js` |
| Session theft | random 256-bit token, HttpOnly + SameSite=Lax + Secure cookie, only the hash is stored, 7-day expiry | `middleware/auth.js` |
| CSRF | `SameSite=Lax` cookie; state-changing requests are JSON `fetch` calls | `middleware/auth.js` |
| Privilege escalation | role always `customer` on register; `requireAdmin` on the server | `routes/auth.js`, `server.js` |
| Reading others' orders | owner check, 404 otherwise | `routes/orders.js` |
| Invalid data | server validation of every input, DB `CHECK`/`UNIQUE`/`FOREIGN KEY` constraints | `lib/validation.js`, `schema.sql` |
| Price manipulation | totals calculated on the server from database prices | `lib/orders.js` |
| Password guessing | 10 failed logins / 15 min per IP; same error message for unknown email and wrong password | `routes/auth.js` |
| Open redirect | login `next` parameter must start with `/` (not `//`) | `public/js/auth.js` |
| Information leaks | 500 errors return a generic message; secrets in `.env` (ignored by Git), `.env.example` has no real secrets | `server.js`, `.gitignore` |
| Clickjacking, MIME sniffing | `helmet` headers (`X-Frame-Options`, `X-Content-Type-Options: nosniff`, …) | `server.js` |
| Large payloads | JSON limit 100 KB, JSON upload 1 MB, images 2 MB | `server.js`, `routes/admin.js` |

## 20. Cookie consent

`common.js` shows a banner on the first visit (`showCookieBanner`) with **Accept** and **Reject**. The choice is saved in the cookie `paperly_consent` (6 months).

- **Essential** (no consent needed): `paperly_session` (login), `paperly_consent` (the choice itself), localStorage `paperly_cart`.
- **Optional:** `paperly_recent` (recently viewed products, shown on the homepage). `rememberViewedProduct` writes it **only if** `getConsent() === 'accepted'`. Rejecting deletes it (`setConsent`).
- The *Change cookie preferences* button on the Cookie Policy page opens the banner again.

## 21. Frontend details

- `api(url, options)` wraps `fetch`: sends JSON, includes the cookie, and throws an `Error` with the server's message and `details`.
- `renderHeader()` and `renderFooter()` build the header and footer on every page (single source, no copy-paste). The header asks `/api/auth/me` and shows *Log in/Register* or *My orders/Admin panel/Log out*.
- `productCardHtml(product)` renders a card (image, discount badge, price with strikethrough, stock text, *Add to cart*). It is reused on the homepage, catalog and recommendations.
- Event delegation: one click listener handles every `[data-add-to-cart]` button.
- Responsive CSS (`public/css/style.css`): CSS grid with breakpoints at 1000 px, 860 px (menu button, one-column layouts) and 560 px (2-column product grid, stacked forms).

## 22. Tests

`npm test` → `node --test tests/`:

- `tests/pricing.test.js`: 30-day rule (simple discount, lowest of several prices, old prices ignored, price increase, fake discount).
- `tests/discounts.test.js`: code validity (dates inclusive, inactive, expired, used up, unlimited), percent/fixed calculation, RON→bani conversion.
- `tests/api.test.js`: starts the real server with a **temporary database** (`tests/helpers.js` sets `DATA_DIR` to a temp folder) and uses `fetch` like a browser, keeping the session cookie. It covers every scenario of the requirements (see REQUIREMENTS.md).

## 23. Deployment

- The app needs Node.js ≥ 22.13 and a **persistent folder** for `DATA_DIR` (the database file and uploaded images). Without a persistent disk, the database would be reset on every redeploy.
- `Dockerfile`: `node:24-alpine`, installs production dependencies (`npm ci --omit=dev`), sets `NODE_ENV=production` and `DATA_DIR=/data`, runs `node server.js`.
- On the first start, `server.js` sees an empty database (`isInitialized()` is false) and creates the schema and demo data automatically.
- `NODE_ENV=production` turns on `Secure` cookies, `trust proxy` (the platform's HTTPS proxy) and `upgrade-insecure-requests`.
- `GET /api/health` returns `{"status":"ok"}` for the platform's health check.
- HTTPS is provided by the hosting platform. Full steps: `docs/DEPLOYMENT.md`.
