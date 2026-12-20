# Paperly — Presentation Script and Demonstration Plan

**Total time:** about 10 minutes = **5 minutes demonstration** + **5 minutes technical questions**.
**Speaker:** Elian Jazzan · Language: English

---

## 0. Before the presentation (checklist)

1. Run `npm run db:init` so the demo data is fresh (15 products, 2 demo orders, 5 discount codes). On the published site, use it as it is.
2. Start the app: `npm start` → http://localhost:3000 (or open the published HTTPS link).
3. Open **two browser windows**:
   - **Window A** (normal): the shop, logged out, cookie banner visible.
   - **Window B** (private/incognito): log in as **admin** (`admin@paperly.test`; locally the password is `Admin123!`, on the published site use your private Railway password) and open `/admin`.
4. Have the file `public/samples/sample-products-import-with-errors.json` ready on the desktop.
5. Open in **Visual Studio Code** (tabs in this order): `lib/orders.js`, `lib/pricing.js`, `middleware/auth.js`, `lib/products.js`, `lib/importer.js`, `database/schema.sql`, `README.md`.
6. Run `npm test` once before, so you can say "38 tests pass".

## 1. Introduction (≈ 20 seconds)

> "Good morning. My project is **Paperly**, a fictional online stationery store for notebooks, writing supplies and planners. It is built with **HTML, CSS and vanilla JavaScript** on the frontend, **Node.js with Express** on the backend and a **SQLite** database. It implements Level 1 and Level 2 and four advanced functionalities: **A3 REST API, A6 recommendations, A8 discount codes and A11 JSON catalog import**. As the README declares, I used AI tools, Claude and ChatGPT, and I will explain any part of the code."

## 2. Demonstration (≈ 4 minutes 40 seconds)

### Part 1 — Homepage, catalog and search (≈ 60 s) · Window A

| Step | Action | What to say |
| --- | --- | --- |
| 1 | Show the homepage. Click **Accept** on the cookie banner. | "This is the homepage: logo, navigation, categories, featured products and the cart. The cookie banner has Accept and Reject. The optional cookie is only set after Accept." |
| 2 | Point at *Weekly Planner*: **44.99 RON, 54.99 crossed out, −18%**. | "Discounts show the lowest price of the 30 days before the reduction. The price history is stored in the database." |
| 3 | Click **Notebooks** in the menu. | "Products are listed by category. All prices are in RON with VAT included." |
| 4 | Click **Shop all** (clears the category), type `planner` in search, set max price `50`, sort *Price, low to high*, **Apply**. Expected: Monthly, Weekly, Daily Planner. | "Search by name, category and price filters, and sorting. The filtering happens in SQL on the server." |

### Part 2 — Customer, cart, checkout, confirmation (≈ 90 s) · Window A

| Step | Action | What to say |
| --- | --- | --- |
| 5 | Open **Fountain Pen** (only 3 left). Show *You may also like*. Set quantity `5` → **Add to cart**. | "The product page has name, image, description, price, stock and Add to cart. I asked for 5, but only 3 were added because the cart never exceeds stock. Below are the A6 recommendations from the same category." |
| 6 | Add **A5 Notebook** from the recommendations or the catalog. Open **Cart**, press **+** and **−** once. | "The cart is kept in localStorage, so it stays while navigating. Subtotals and totals are calculated by the server from database prices." |
| 7 | Click **Log in to checkout** → log in as `customer@paperly.test` / `Customer123!`. | "Checkout needs an account. Passwords are hashed with bcrypt." |
| 8 | Fill phone `0712 345 678` and address `Strada Exemplului 12, Craiova, Dolj`. Enter code **`SUMMER15`** → Apply (expired). Then **`WELCOME10`** → Apply. | "A8: the server validates discount codes. SUMMER15 is expired. WELCOME10 gives 10%." |
| 9 | Choose *Parcel locker* → **Place order**. | "The order, its items, the stock decrease and the code usage are saved in one database transaction." |
| 10 | Show the confirmation: **order number** + summary. Click **My orders**. | "Here is the unique order number and the full summary. The cart was cleared only after the order was created. My orders shows the history with dates, products, totals and statuses." |

### Part 3 — Administration (≈ 80 s) · Window B (admin)

| Step | Action | What to say |
| --- | --- | --- |
| 11 | Refresh `/admin`. Open the **Orders** tab, click **Details** on the new order. | "This panel is protected on the server: customers get 403. Here is the order I just placed." |
| 12 | Change its status to **Confirmed**. (Optional: refresh *My orders* in Window A.) | "The customer immediately sees the new status." |
| 13 | **Products** tab → **+ Add product**: name `Kraft Sketchbook`, category Notebooks, price `32.50`, stock `12`, description `Sketchbook with recycled kraft paper.`, upload any PNG/JPG (optional) → **Save**. | "Administrators add, edit and delete products and manage images, prices and stock. Fountain Pen now shows stock 0 after my order." |

### Part 4 — Advanced functionalities (≈ 50 s) · Window B

| Step | Action | What to say |
| --- | --- | --- |
| 14 | **Import products (JSON)** tab → upload `sample-products-import-with-errors.json` → **Import**. | "A11: the file is parsed and every product is validated: required fields, price, stock, category and duplicates. One valid product was imported. The other six show clear error messages." |
| 15 | **Discount codes** tab. | "A8: percentage and fixed codes with start and expiry dates, usage limits and tracking, and active/inactive status." |
| 16 | Open **`/api-docs`**. Expand `GET /api/products` → *Try it out* → Execute. | "A3: the REST API for products and orders, documented with OpenAPI and Swagger. Product write endpoints and admin endpoints need an administrator session; customers get 403." |

> "Thank you. I am ready for your questions."

**Backup if time is short:** skip step 13's image upload and step 16's *Try it out*.

## 3. Source files to open during questions

| Topic | File → function |
| --- | --- |
| Order + transaction + stock | `lib/orders.js` → `createOrder`, `priceOrder`; `database/db.js` → `transaction` |
| Login, sessions, roles | `routes/auth.js` → `/login`, `/register`; `middleware/auth.js` → `startSession`, `loadUser`, `requireAdmin` |
| Database design | `database/schema.sql` |
| 30-day price rule | `lib/pricing.js` → `lowestPriceBeforeCurrent` |
| Search / filters / recommendations | `lib/products.js` → `findProducts`, `findRecommendations` |
| Discount codes | `lib/discounts.js` → `getCodeProblem`, `calculateDiscount` |
| JSON import | `lib/importer.js` → `importProducts` |
| XSS protection | `public/js/common.js` → `escapeHtml`; `server.js` → `helmet` CSP |
| Cart | `public/js/common.js` → `addToCart`, `getCart`; `public/js/cart.js` |
| Tests | `tests/api.test.js` |

## 4. Important technical concepts (one sentence each)

- **Client–server:** the browser shows pages and sends HTTP requests; the server applies the rules and talks to the database.
- **Middleware:** a function that runs before the route handler, e.g. `loadUser` or `requireAdmin`.
- **REST:** resources at URLs + HTTP methods (GET/POST/PUT/PATCH/DELETE) + JSON + status codes.
- **Parameterized query:** SQL with `?` placeholders; values are sent separately, so they cannot change the SQL.
- **Transaction:** a group of SQL statements that succeed together or are all undone (ROLLBACK).
- **Hashing vs encryption:** a hash cannot be reversed, encryption can. Passwords must be hashed.
- **Session cookie:** a random token in an HttpOnly cookie, linked to the user in the `sessions` table.
- **Foreign key:** a column that must match a primary key in another table (`orders.user_id → users.id`).
- **Bani:** prices are stored as whole numbers (1999 = 19.99 RON) to avoid floating-point errors.

## 5. Possible questions and answers

**Why did you choose Node.js?**
Node.js runs JavaScript on the server, so the frontend and backend use the same language. It handles many requests efficiently with its non-blocking model, and npm gives ready-made packages like Express and bcrypt. It also includes a SQLite module, so I did not need to install a database server.

**What is Express.js?**
Express is a minimal web framework for Node.js. It gives me routing, which maps a method and URL like `GET /api/products/:id` to a function, and middleware, which are functions that run before the routes, such as `express.json()` for parsing bodies, `loadUser` for the session and `requireAdmin` for permissions. The routes are in the `routes/` folder.

**Why did you use SQLite?**
SQLite is a real relational database with SQL, primary and foreign keys, constraints and transactions, but it is stored in a single file and needs no separate server. For a small shop that is simpler to install, back up and deploy. On the hosting platform the file is on a persistent disk.

**What is the difference between frontend and backend?**
The frontend is what runs in the browser: the HTML pages, the CSS design and the JavaScript in `public/js`, which displays data and sends requests. The backend is the Node.js server: it receives the requests, checks authentication and validation, runs the business rules such as prices, stock and discounts, and reads and writes the database. The frontend can be modified by the user, so all important decisions are made on the backend.

**How does your database work?**
There are eight tables in `database/schema.sql`: users, sessions, categories, products, product_price_history, discount_codes, orders and order_items. Each has an integer primary key, except sessions, which uses the token hash. Foreign keys connect them, for example `products.category_id → categories.id` and `order_items.order_id → orders.id`. Constraints like `CHECK (stock >= 0)` and `UNIQUE` emails protect the data. Money is stored as integer bani.

**How are products and orders related?**
Through the `order_items` table. One order has many items, each item points to a product, and a product can appear in many orders, so it is a many-to-many relationship. Each item also copies the product name and unit price at purchase time, so old orders stay correct if a product is changed or deleted. On delete, `product_id` becomes NULL.

**How are passwords protected?**
They are hashed with bcrypt (cost 10) in `routes/auth.js` and only the hash is stored. bcrypt adds a random salt and is deliberately slow, so the hash cannot be reversed and brute force is expensive. Login uses `bcrypt.compare`. There is also a limit of 10 failed attempts per IP in 15 minutes, and the same error message for a wrong email or a wrong password.

**How do you prevent SQL injection?**
Every query uses prepared statements with `?` placeholders, for example `db.prepare('SELECT * FROM products WHERE id = ?').get(id)`. The value is sent separately from the SQL, so it is always treated as data. Where the SQL itself changes, like the sort order, I use a whitelist, `SORT_OPTIONS`. A test sends `' OR 1=1 --` as the search and gets zero results.

**How do you prevent XSS?**
Every value inserted into the page with `innerHTML` goes through `escapeHtml`, which turns `<`, `>`, `"` and `'` into HTML entities, so text from the database or the user cannot become HTML. In addition, helmet sends a Content Security Policy with `script-src 'self'`, so the browser refuses inline or injected scripts. Uploads only accept real PNG, JPEG or WebP files, checked by their first bytes, and the session cookie is HttpOnly, so scripts cannot read it.

**How do customer and administrator permissions work?**
Each user has a role column, `customer` or `admin`. Public registration always inserts `customer`. On every request, `loadUser` finds the user from the session cookie. `requireAuth` returns 401 when nobody is logged in, and `requireAdmin` returns 403 for customers. All `/api/admin` routes and product changes use `requireAdmin`, and the `/admin` page itself is only sent to admins. For orders, a customer only gets orders where `user_id` is their id; other orders return 404.

**How does the shopping cart work?**
The cart is in localStorage as a list of product ids and quantities, so it survives page changes and works for guests. It never stores prices. The cart and checkout pages send it to `POST /api/orders/quote`, and the server calculates prices, subtotals, discount, delivery and total from the database. `addToCart` limits quantities to the stock, and the server checks the stock again when the order is placed.

**How is stock updated?**
In `createOrder`, inside the transaction, for each product: `UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?`. If no row is updated, there is not enough stock, an error is thrown and everything is rolled back. Out-of-stock products cannot be added to the cart, and the server returns 409 if someone tries through the API.

**Why do you use database transactions?**
Creating an order changes several tables: orders, order_items, products' stock and the discount code counter. A transaction makes these changes all-or-nothing. If any step fails, for example the second product has no stock, ROLLBACK undoes everything, so we never get an order without a stock update or the opposite. `BEGIN IMMEDIATE` also prevents two simultaneous orders from buying the last item.

**What is a REST API?**
An interface where resources such as products and orders have URLs, and the HTTP method says the action: GET reads, POST creates, PUT updates, DELETE deletes. Data is exchanged as JSON, and status codes describe the result: 200, 201, 400, 401, 403, 404, 409. My API is documented with OpenAPI at `/api-docs`.

**How does your recommendation algorithm work?**
`findRecommendations` in `lib/products.js` runs one SQL query: products from the same category, excluding the current product, ordered first by availability (`stock > 0` first) and then by price closest to the current product, limited to 4. It is simple and fully explainable. No AI is needed.

**How are discount codes validated?**
On the server, in `getCodeProblem`: the code must exist, be active, today must be between the start and expiry dates (inclusive), and `used_count` must be below `max_uses` (NULL means unlimited). The discount is calculated on the server: a percentage of the subtotal or a fixed amount, never more than the subtotal. When the order is placed, `used_count` is increased inside the transaction with a condition that it is still below the limit.

**How does JSON catalog import work?**
The admin uploads a .json file. multer receives it, `parseImportFile` parses it with `JSON.parse`, and `importProducts` checks each product: required fields, name and description length, price as a positive RON amount with two decimals, whole-number stock, an existing category, and duplicates in the database or in the same file. Valid products are inserted in one transaction, invalid ones are skipped, and a summary with an error message per entry is returned.

**What AI tools did you use?**
Two, both declared in the README. Claude, through Claude Code in VS Code, for implementation, code generation, debugging, testing and documentation. ChatGPT for planning, choosing the technologies, organising the requirements and preparing the instructions. The professor allows AI, but I am responsible for understanding the code, so I kept it simple and studied it with EXPLANATION.md.

**Can you explain the code generated by AI?**
Yes. Open any file, for example `lib/orders.js`, and walk through it: `normalizeItems` validates and merges the cart, `priceOrder` calculates prices, stock problems, discount and shipping from the database, and `createOrder` validates the form and runs the transaction that inserts the order and items and decreases stock. I can do the same for any other file.

**Additional likely questions**

- *Why integer bani?* Floating-point numbers cannot represent values like 0.1 exactly. Integers make every calculation exact. Conversion to RON happens only for display (`formatPrice`).
- *What happens if the server restarts?* Products, orders and sessions are in the SQLite file, so nothing is lost. The cart is in the browser.
- *Why is the admin page outside `public/`?* So it is not served as a static file. The `/admin` route checks the role first.
- *What does `SameSite=Lax` do?* The browser does not send the session cookie with POST requests from other websites, which blocks CSRF attacks.
- *How did you test?* 38 automated tests with the Node.js test runner, including integration tests on a temporary database, plus manual and automated browser checks on desktop, tablet and mobile.
