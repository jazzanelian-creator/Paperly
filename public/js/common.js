// Shared frontend code used by every page: API helper, safe HTML, prices, cart, header/footer, cookie consent.
// Plain browser JavaScript (no framework). Functions defined here are global and used by the page scripts.

// ---------- Safety and formatting ----------

/** Escapes text before inserting it into HTML, so user/database text can never become HTML or <script> (XSS protection). */
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 1999 (bani) -> "19.99 RON" */
function formatPrice(bani) {
  return (bani / 100).toFixed(2) + ' RON';
}

/** "2026-12-20 14:05:00" (UTC from SQLite) -> local readable date */
function formatDate(dbDate, withTime = true) {
  const date = new Date(dbDate.replace(' ', 'T') + 'Z');
  const options = withTime
    ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: 'short', year: 'numeric' };
  return date.toLocaleString('en-GB', options);
}

function getQueryParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

// ---------- API helper ----------

/**
 * Calls the backend and returns the parsed JSON.
 * Throws an Error whose message (and .details list) come from the server's error response.
 */
async function api(url, options = {}) {
  const settings = { credentials: 'same-origin', ...options, headers: { ...(options.headers || {}) } };
  if (options.body !== undefined && !(options.body instanceof FormData)) {
    settings.headers['Content-Type'] = 'application/json';
    settings.body = JSON.stringify(options.body);
  }
  const response = await fetch(url, settings);
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error((data && data.error) || 'Something went wrong. Please try again.');
    error.status = response.status;
    error.details = (data && data.details) || [];
    throw error;
  }
  return data;
}

/** Shows an error (with optional list of details) inside a container element. */
function showError(container, error) {
  const details = error.details && error.details.length
    ? '<ul>' + error.details.map((d) => `<li>${escapeHtml(d)}</li>`).join('') + '</ul>'
    : '';
  container.innerHTML = `<div class="alert alert-error" role="alert">${escapeHtml(error.message)}${details}</div>`;
}

function showToast(html) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  toast.innerHTML = html; // callers only pass escaped text
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

// ---------- Current user ----------

let currentUserPromise = null;

/** Returns the logged-in user ({ id, full_name, email, role }) or null. Asked once per page. */
function getCurrentUser() {
  if (!currentUserPromise) {
    currentUserPromise = api('/api/auth/me').then((data) => data.user).catch(() => null);
  }
  return currentUserPromise;
}

async function logout() {
  await api('/api/auth/logout', { method: 'POST' });
  window.location.href = '/';
}

// ---------- Shopping cart (stored in the browser's localStorage) ----------
// The cart only keeps product ids and quantities: [{ productId, quantity }].
// Prices and stock are always read again from the server, so changing localStorage cannot change a price.

const CART_KEY = 'paperly_cart';

function getCart() {
  try {
    const cart = JSON.parse(localStorage.getItem(CART_KEY)) || [];
    return Array.isArray(cart) ? cart.filter((i) => Number.isInteger(i.productId) && Number.isInteger(i.quantity) && i.quantity > 0) : [];
  } catch {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  updateCartCount();
}

function getCartCount() {
  return getCart().reduce((sum, item) => sum + item.quantity, 0);
}

/**
 * Adds a product to the cart without going above the available stock.
 * Returns the number of items actually added.
 */
function addToCart(productId, quantity, stock) {
  const cart = getCart();
  const item = cart.find((i) => i.productId === productId);
  const current = item ? item.quantity : 0;
  const allowed = Math.max(0, Math.min(quantity, stock - current, 99 - current));
  if (allowed > 0) {
    if (item) item.quantity += allowed;
    else cart.push({ productId, quantity: allowed });
    saveCart(cart);
  }
  return allowed;
}

function setCartQuantity(productId, quantity) {
  const cart = getCart();
  const item = cart.find((i) => i.productId === productId);
  if (item) {
    item.quantity = quantity;
    saveCart(cart.filter((i) => i.quantity > 0));
  }
}

function removeFromCart(productId) {
  saveCart(getCart().filter((i) => i.productId !== productId));
}

function clearCart() {
  saveCart([]);
}

/** Cart in the format expected by the API: [{ product_id, quantity }] */
function cartForApi() {
  return getCart().map((i) => ({ product_id: i.productId, quantity: i.quantity }));
}

function updateCartCount() {
  document.querySelectorAll('[data-cart-count]').forEach((el) => { el.textContent = getCartCount(); });
}

// "Add to cart" buttons anywhere on the page: <button data-add-to-cart="ID" data-stock="N" data-name="...">
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-add-to-cart]');
  if (!button) return;
  const productId = Number(button.dataset.addToCart);
  const stock = Number(button.dataset.stock);
  const quantityInput = button.dataset.quantityInput ? document.querySelector(button.dataset.quantityInput) : null;
  const quantity = quantityInput ? Math.max(1, parseInt(quantityInput.value, 10) || 1) : 1;
  const added = addToCart(productId, quantity, stock);
  const name = escapeHtml(button.dataset.name || 'Product');
  if (added === 0) {
    showToast(`You already have the maximum available quantity of ${name} in your cart.`);
  } else if (added < quantity) {
    showToast(`Only ${added} more ${name} could be added (stock limit). <a href="/cart.html">View cart</a>`);
  } else {
    showToast(`${name} was added to your cart. <a href="/cart.html">View cart</a>`);
  }
});

// ---------- Product card (used on home, catalog and product pages) ----------

function priceHtml(product) {
  if (product.previous_price_bani) {
    return `<span class="price price-sale">${formatPrice(product.price_bani)}</span>`
      + `<span class="price-old" title="Lowest price in the 30 days before the discount">${formatPrice(product.previous_price_bani)}</span>`;
  }
  return `<span class="price">${formatPrice(product.price_bani)}</span>`;
}

function stockHtml(product) {
  if (product.stock === 0) return '<span class="stock stock-out">Out of stock</span>';
  if (product.stock <= 5) return `<span class="stock stock-low">Only ${product.stock} left</span>`;
  return '<span class="stock stock-ok">In stock</span>';
}

function productCardHtml(product) {
  const url = `/product.html?id=${product.id}`;
  const badge = product.discount_percent
    ? `<span class="badge">-${product.discount_percent}%</span>`
    : (product.stock === 0 ? '<span class="badge badge-muted">Sold out</span>' : '');
  return `
    <article class="product-card">
      <a class="product-card-image" href="${url}">
        <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy" width="400" height="400">
        ${badge}
      </a>
      <div class="product-card-body">
        <span class="category-label">${escapeHtml(product.category_name)}</span>
        <h3><a href="${url}">${escapeHtml(product.name)}</a></h3>
        <div>${priceHtml(product)}</div>
        ${stockHtml(product)}
        <div class="product-card-footer">
          <button class="btn btn-small" data-add-to-cart="${product.id}" data-stock="${product.stock}"
                  data-name="${escapeHtml(product.name)}" ${product.stock === 0 ? 'disabled' : ''}>
            ${product.stock === 0 ? 'Unavailable' : 'Add to cart'}
          </button>
        </div>
      </div>
    </article>`;
}

// ---------- Cookie consent ----------
// Essential storage (session cookie, cart, the consent choice itself) is always used because the shop needs it.
// The only non-essential cookie is "paperly_recent" (recently viewed products), set ONLY after "Accept".

const CONSENT_COOKIE = 'paperly_consent';
const RECENT_COOKIE = 'paperly_recent';

function readCookie(name) {
  const match = document.cookie.split('; ').find((c) => c.startsWith(name + '='));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
}

function writeCookie(name, value, days) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${days * 86400}; Path=/; SameSite=Lax${secure}`;
}

function deleteCookie(name) {
  document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax`;
}

/** 'accepted', 'rejected' or null (not chosen yet) */
function getConsent() {
  return readCookie(CONSENT_COOKIE);
}

function setConsent(choice) {
  writeCookie(CONSENT_COOKIE, choice, 180); // remember the choice for 6 months
  if (choice !== 'accepted') deleteCookie(RECENT_COOKIE); // remove non-essential cookies after rejection
  document.querySelector('.cookie-banner')?.remove();
  document.dispatchEvent(new CustomEvent('consentchange', { detail: choice }));
}

function showCookieBanner() {
  if (document.querySelector('.cookie-banner')) return;
  const banner = document.createElement('div');
  banner.className = 'cookie-banner';
  banner.setAttribute('role', 'dialog');
  banner.setAttribute('aria-label', 'Cookie consent');
  banner.innerHTML = `
    <p>We use essential cookies to keep you logged in and remember your cart. With your permission we also use one
       optional cookie to show the products you viewed recently. <a href="/cookies.html">Cookie Policy</a></p>
    <div class="cookie-banner-actions">
      <button class="btn btn-outline btn-small" data-consent="rejected">Reject</button>
      <button class="btn btn-small" data-consent="accepted">Accept</button>
    </div>`;
  banner.addEventListener('click', (event) => {
    const button = event.target.closest('[data-consent]');
    if (button) setConsent(button.dataset.consent);
  });
  document.body.appendChild(banner);
}

/** Remembers a viewed product id - only when the visitor accepted optional cookies. */
function rememberViewedProduct(productId) {
  if (getConsent() !== 'accepted') return;
  const ids = getRecentlyViewed().filter((id) => id !== productId);
  ids.unshift(productId);
  writeCookie(RECENT_COOKIE, ids.slice(0, 4).join(','), 30);
}

function getRecentlyViewed() {
  if (getConsent() !== 'accepted') return [];
  return (readCookie(RECENT_COOKIE) || '').split(',').map(Number).filter((id) => Number.isInteger(id) && id > 0);
}

// ---------- Header and footer ----------

async function renderHeader() {
  const header = document.getElementById('site-header');
  if (!header) return;
  const page = window.location.pathname;
  const navLink = (href, label) => `<a href="${href}" ${page === href ? 'class="active" aria-current="page"' : ''}>${label}</a>`;

  header.className = 'site-header';
  header.innerHTML = `
    <div class="container header-inner">
      <a class="brand" href="/"><img src="/images/logo.svg" alt="" width="36" height="36"><span>Paperly</span></a>
      <button class="menu-toggle" aria-expanded="false" aria-controls="main-nav">Menu</button>
      <nav class="main-nav" id="main-nav" aria-label="Main navigation">
        ${navLink('/', 'Home')}
        ${navLink('/catalog.html', 'Shop all')}
        <a href="/catalog.html?category=notebooks">Notebooks</a>
        <a href="/catalog.html?category=writing-supplies">Writing Supplies</a>
        <a href="/catalog.html?category=planners">Planners</a>
      </nav>
      <div class="header-actions" id="header-actions">
        <a href="/login.html">Log in</a>
        <a class="cart-link" href="/cart.html">Cart <span class="cart-count" data-cart-count>0</span></a>
      </div>
    </div>`;

  header.querySelector('.menu-toggle').addEventListener('click', (event) => {
    const open = header.classList.toggle('open');
    event.currentTarget.setAttribute('aria-expanded', String(open));
  });
  updateCartCount();

  const user = await getCurrentUser();
  const actions = document.getElementById('header-actions');
  const cartLink = '<a class="cart-link" href="/cart.html">Cart <span class="cart-count" data-cart-count>0</span></a>';
  if (user) {
    actions.innerHTML = `
      ${user.role === 'admin' ? '<a href="/admin">Admin panel</a>' : ''}
      <a href="/my-orders.html">My orders</a>
      <span class="muted small">Hi, ${escapeHtml(user.full_name.split(' ')[0])}</span>
      <button class="link-button" id="logout-button">Log out</button>
      ${cartLink}`;
    document.getElementById('logout-button').addEventListener('click', logout);
  } else {
    actions.innerHTML = `<a href="/login.html">Log in</a><a href="/register.html">Register</a>${cartLink}`;
  }
  updateCartCount();
}

function renderFooter() {
  const footer = document.getElementById('site-footer');
  if (!footer) return;
  footer.className = 'site-footer';
  footer.innerHTML = `
    <div class="container footer-grid">
      <div>
        <h3>Paperly</h3>
        <p class="small">Notebooks, writing supplies and planners for students and everyone who likes paper.</p>
        <p class="small">Paperly is a fictional store created for a university project. No real orders are delivered.</p>
      </div>
      <div>
        <h3>Shop</h3>
        <ul>
          <li><a href="/catalog.html?category=notebooks">Notebooks</a></li>
          <li><a href="/catalog.html?category=writing-supplies">Writing Supplies</a></li>
          <li><a href="/catalog.html?category=planners">Planners</a></li>
          <li><a href="/my-orders.html">My orders</a></li>
          <li><a href="/api-docs">API documentation</a></li>
        </ul>
      </div>
      <div>
        <h3>Legal</h3>
        <ul>
          <li><a href="/terms.html">Terms and Conditions</a></li>
          <li><a href="/privacy.html">Privacy Policy (GDPR)</a></li>
          <li><a href="/cookies.html">Cookie Policy</a></li>
          <li><a href="/returns.html">Return Policy</a></li>
          <li><a href="/contact.html">Contact</a></li>
        </ul>
      </div>
      <div class="footer-consumer">
        <h3>Contact</h3>
        <p class="small">SC Paperly Demo SRL (fictional)<br>
          Strada Hârtiei 10, Craiova, Dolj<br>
          <a href="mailto:contact@paperly.test">contact@paperly.test</a> · 0251 000 000</p>
        <a class="consumer-link" href="https://anpc.ro/" target="_blank" rel="noopener noreferrer">ANPC – National Authority for Consumer Protection</a>
        <a class="consumer-link" href="https://anpc.ro/sal/" target="_blank" rel="noopener noreferrer">SAL – Alternative Dispute Resolution (ANPC)</a>
        <a class="consumer-link" href="https://consumer-redress.ec.europa.eu/" target="_blank" rel="noopener noreferrer">SOL – EU online dispute resolution (EU consumer redress)</a>
      </div>
    </div>
    <div class="footer-bottom">
      <div class="container">© ${new Date().getFullYear()} Paperly · Educational demonstration project by Elian Jazzan, University of Craiova · Prices in RON, VAT included.</div>
    </div>`;
}

document.addEventListener('DOMContentLoaded', () => {
  renderHeader();
  renderFooter();
  if (!getConsent()) showCookieBanner();
  // "Change cookie preferences" button on the Cookie Policy page
  document.querySelectorAll('[data-open-cookie-banner]').forEach((button) => {
    button.addEventListener('click', showCookieBanner);
  });
});

// Keep the cart counter in sync when the cart changes in another tab
window.addEventListener('storage', (event) => {
  if (event.key === CART_KEY) updateCartCount();
});
