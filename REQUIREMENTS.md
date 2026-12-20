# Paperly — Requirements Checklist

Status legend:
- ✅ **Tested (auto)**: implemented and covered by an automated test that passes (`npm test`, 38/38 passing on 20 Dec 2026).
- ✅ **Tested (browser)**: implemented and verified by driving the real UI in Chrome (scripted end-to-end run with screenshots at 1366 px, 820 px and 390 px widths).
- 🟡 **Implemented**: done; not covered by an automated test (checked manually or by reading).
- ✅ **Verified (production)**: checked on the published Railway site (https://paperly-production-22e0ae40.up.railway.app) on 20 Dec 2026.

## Level 1 — Mandatory

| # | Requirement | Implementation | Status |
| --- | --- | --- | --- |
| 1.1 | Homepage: brand name + logo, navigation, categories, featured products, cart access, responsive | `public/index.html`, `public/js/home.js`, `common.js` → `renderHeader`, `public/images/logo.svg` | ✅ Tested (browser) |
| 1.2 | ≥ 15 products, ≥ 3 categories, listing by category | `database/seed.js` (15 products, 3 categories), `catalog.html`, `GET /api/products?category=` | ✅ Tested (auto + browser) |
| 1.2 | Individual product page | `product.html?id=`, `product.js`, `GET /api/products/:id` | ✅ Tested (auto + browser) |
| 1.3 | Name, image, description, price in RON incl. VAT, stock, Add to cart | `product.js` → `renderProduct` | ✅ Tested (auto + browser) |
| 1.4 | Cart: add, remove, +/−, subtotal, total, persistence across pages | `common.js` (localStorage cart), `cart.js`, `POST /api/orders/quote` | ✅ Tested (auto + browser) |
| 1.4 | Quantities cannot exceed stock | `addToCart` (client), `priceOrder`/`createOrder` (server) | ✅ Tested (auto + browser) |
| 1.5 | Checkout form: name, phone, email, address, delivery, payment (cash on delivery); validation | `checkout.html`, `checkout.js` → `validateForm`; server `validateCustomer` | ✅ Tested (auto + browser) |
| 1.6 | Unique order number, saved in SQLite with items/quantities, shown with full summary, cart cleared only after success | `lib/orders.js` → `generateOrderNumber`, `createOrder`; `order.html`; `checkout.js` → `clearCart()` after 201 | ✅ Tested (auto + browser) |
| 1.7 | Protected admin panel: add/edit/delete products, images, prices, stock, view orders and order details | `views/admin.html`, `admin.js`, `routes/products.js`, `routes/admin.js`, `requireAdminPage` | ✅ Tested (auto + browser) |
| 1.8 | Products and orders in a real SQLite database (no hardcoded data) | `database/schema.sql`, `database/db.js` | ✅ Tested (auto) |
| 1.9 | Responsive: desktop, tablet, mobile | `public/css/style.css` (breakpoints 1000/860/560 px) | ✅ Tested (browser: no horizontal overflow at 390 px and 820 px, mobile menu) |
| 1.10 | Git repository + complete README.md | `.git`, `README.md`, `.gitignore`, https://github.com/jazzanelian-creator/Paperly | ✅ Pushed to GitHub (`main`) |

## Level 2 — Intermediate

| # | Requirement | Implementation | Status |
| --- | --- | --- | --- |
| 2.1 | Registration, login, logout | `routes/auth.js`, `login.html`, `register.html`, `auth.js` | ✅ Tested (auto + browser) |
| 2.1 | Persistent sessions | `sessions` table, `middleware/auth.js` → `startSession`/`loadUser` (7 days, survives restarts) | ✅ Tested (auto) |
| 2.1 | bcrypt password hashing, never plain text | `bcrypt.hash(…, 10)` in `routes/auth.js`, `seed.js` | ✅ Tested (auto: hash format checked) |
| 2.2 | Customer and administrator roles; server-side authorization | `users.role`, `requireAuth`, `requireAdmin`, `requireAdminPage` | ✅ Tested (auto: 401/403 on every admin endpoint and page) |
| 2.2 | Registration cannot create admins | role hardcoded to `'customer'` | ✅ Tested (auto: `role: "admin"` ignored) |
| 2.3 | My Orders: orders, dates, numbers, products, totals, statuses; only own orders | `my-orders.html`, `GET /api/orders`, `GET /api/orders/:number` (owner/admin) | ✅ Tested (auto + browser) |
| 2.4 | Admin changes status New/Confirmed/Shipped/Delivered/Cancelled; customer sees it | `PATCH /api/admin/orders/:number/status`, admin *Orders* tab | ✅ Tested (auto + browser) |
| 2.5 | Stock decreases on order; out-of-stock not orderable; server-side validation; transaction | `createOrder` + `transaction()`; `UPDATE … WHERE stock >= ?` | ✅ Tested (auto: decrease, 409, rollback of mixed order) |
| 2.6 | Search by name, category filter, min/max price, sort price asc/desc, newest | `lib/products.js` → `findProducts`, `catalog.js` | ✅ Tested (auto + browser) |
| 2.7 | Discounts: current price, strikethrough previous price, percentage; previous = lowest price of the previous 30 days; price history | `product_price_history`, `lib/pricing.js`, `priceHtml` | ✅ Tested (auto: 6 unit tests + API) |
| 2.8 | Server-side validation | `lib/validation.js`, `validateProduct`, `validateCustomer`, `validateDiscountCode`, importer | ✅ Tested (auto) |
| 2.8 | Parameterized SQL / SQL injection protection | `db.prepare(...).run(?)` everywhere, `SORT_OPTIONS` whitelist | ✅ Tested (auto: injection string in search) |
| 2.8 | XSS protection | `escapeHtml`, CSP `script-src 'self'` (helmet), image path whitelist, upload signature check | ✅ Tested (auto: CSP header, SVG upload refused) |
| 2.8 | Session and cookie security | HttpOnly, SameSite=Lax, Secure in production, hashed tokens, expiry | ✅ Tested (auto: cookie flags) |
| 2.8 | Private order information | owner check, 404 for others | ✅ Tested (auto) |
| 2.8 | Env vars for secrets, safe `.env.example`, no secrets in Git | `config.js`, `.env.example`, `.gitignore` (`.env`, `data/`) | 🟡 Implemented |
| 2.9 | Legal pages: Terms, Privacy (GDPR), Cookies, Return (14 days), Contact; fictional company | `terms.html`, `privacy.html`, `cookies.html`, `returns.html`, `contact.html` | ✅ Tested (browser) |
| 2.10 | Cookie banner with Accept/Reject, preference saved, no optional cookies before consent | `common.js` → `showCookieBanner`, `setConsent`, `rememberViewedProduct` | ✅ Tested (browser: `paperly_recent` only after Accept) |
| 2.11 | Footer: legal links, contact, ANPC, SOL | `common.js` → `renderFooter` (ANPC, ANPC SAL, SOL → EU consumer redress) | ✅ Tested (browser). Links checked 20 Dec 2026: anpc.ro OK; old SAL URL was 404, replaced with `anpc.ro/sal/`; EU ODR (SOL) closed 20 Jul 2025, so the link points to consumer-redress.ec.europa.eu |
| 2.12 | Online deployment with HTTPS | Railway: https://paperly-production-22e0ae40.up.railway.app (`Dockerfile`, volume at `/data`, `/api/health`) | ✅ Verified (production): HTTPS + HTTP→HTTPS redirect, health check, pages, Swagger, data survives redeploy |

## Level 3 — Advanced

| Code | Requirement | Implementation | Status |
| --- | --- | --- | --- |
| **A3** | JSON REST API: list/get/create/update/delete products, authorized order info; methods, status codes, validation, auth | `routes/products.js`, `routes/orders.js`, `routes/admin.js`, `HttpError` + error handler | ✅ Tested (auto) |
| **A3** | OpenAPI/Swagger documentation page | `/api-docs`, `/api/openapi.json`, `scripts/openapi-source.js` | ✅ Tested (auto + browser) |
| **A6** | Similar products on product pages: same category, current excluded, available first | `findRecommendations`, `GET /api/products/:id/recommendations`, `product.js` | ✅ Tested (auto + browser) |
| **A8** | Percentage and fixed codes, start/expiry dates, max uses, usage tracking, active/inactive | `discount_codes` table, `lib/discounts.js` | ✅ Tested (auto) |
| **A8** | Admin management of codes | admin *Discount codes* tab, `/api/admin/discount-codes` CRUD | ✅ Tested (auto + browser) |
| **A8** | Server-side validation; expired/inactive/invalid/used-up rejected; secure totals | `getCodeProblem`, `priceOrder`, `createOrder` (conditional usage update) | ✅ Tested (auto) |
| **A11** | Upload, parsing, required fields, price, stock, category validation, duplicates, clear errors, insertion, summary | `lib/importer.js`, `POST /api/admin/import`, admin *Import* tab | ✅ Tested (auto + browser) |
| **A11** | Example JSON file for the presentation | `public/samples/sample-products-import.json`, `…-with-errors.json` | ✅ Tested (auto) |

## Other project requirements

| Requirement | Location | Status |
| --- | --- | --- |
| Prices stored as integer bani | all `*_bani` columns | ✅ Tested (auto) |
| Order items keep name/price | `order_items.product_name`, `unit_price_bani`; `ON DELETE SET NULL` | ✅ Tested (auto: delete product test) |
| DB initialization script + seed data + reproducible setup | `npm run db:init`, auto-init on first start | ✅ Tested (auto: tests start from an empty folder) |
| Original images | `scripts/generate-images.js` → `public/images/products/*.svg` | 🟡 Implemented |
| Automated tests | `tests/` (38 tests) | ✅ 38/38 pass |
| README with all 17 required items | `README.md` (incl. published URL and deployment verification) | 🟡 Implemented |
| AI usage declaration | `README.md` § 14 | 🟡 Implemented |
| EXPLANATION.md matching the code | `EXPLANATION.md` | 🟡 Implemented |
| PRESENTATION.md (5 + 5 min) | `PRESENTATION.md` | 🟡 Implemented |
| Optional: stationery bundles | — | Not implemented (optional) |

## Production deployment verification (Railway, 20 Dec 2026)

| Check | Result |
| --- | --- |
| HTTPS certificate, HTTP→HTTPS redirect (301), HSTS | ✅ |
| `/api/health` → `{"status":"ok"}` | ✅ |
| Homepage, catalog, product, cart, checkout, login, register, My orders, 5 legal pages, `/api-docs`, `/api/openapi.json` → 200; unknown page → 404 | ✅ |
| 15 products, 3 categories, discounts (−20%, −25%, −18%), recommendations, search | ✅ |
| `/admin` → redirect to login; `/api/admin/orders` → 401 without session | ✅ |
| No administrator password on the public login page or in the API docs | ✅ |
| Local demo admin password `Admin123!` rejected (401) on production | ✅ (after the admin password hash was updated from Railway's `ADMIN_PASSWORD` and admin sessions were ended) |
| Session cookie `HttpOnly`, `Secure`, `SameSite=Lax` | ✅ |
| Persistence: account registered before a redeploy still logs in after it; no "Empty database detected" in the logs; volume mounted at `/data` | ✅ |

## Test scenario coverage (section 14 of the brief)

| Scenario | Test |
| --- | --- |
| Customer registration and login | `registration creates a customer…`, `login, invalid login and logout` |
| Invalid login attempts | `login, invalid login and logout` |
| Administrator authentication / unauthorized admin access | `customers and visitors cannot use admin endpoints or the admin page` |
| Product creation, editing, deletion | `admin creates, edits (price history) and deletes a product` |
| Cart calculations / invalid quantities | `quote calculates totals on the server and reports stock problems` |
| Successful checkout, order creation, stock reduction | `successful checkout saves the order, items, totals and decreases stock` |
| Out-of-stock handling | `out-of-stock products and quantities above stock cannot be ordered (nothing is saved)` |
| Customer order history | `customers can only see their own orders` |
| Order status updates | `admin sees all orders and changes the status; the customer sees the new status` |
| Search, filtering, sorting | `search, category filter, price filters and sorting` |
| Discount calculations, expired/invalid codes, usage limits | `discount codes: …`, `discount code usage limit is enforced…`, `tests/discounts.test.js` |
| Product recommendations | `recommendations: same category, current product excluded, available products first` |
| Valid and invalid JSON imports | three `JSON import: …` tests |
| API authentication and authorization | admin access test + checkout/order tests (401/403/404) |
| Responsive layouts, cookie consent | browser run (screenshots at 1366/820/390 px; consent cookie checks) |
