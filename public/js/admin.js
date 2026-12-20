// Administration panel: products, orders, discount codes and JSON import.
// The page itself is only sent to administrators, and every /api/admin and product-changing endpoint
// checks the role again on the server - this script is only the user interface.

const DEFAULT_IMAGES = {
  notebooks: '/images/products/default-notebooks.svg',
  'writing-supplies': '/images/products/default-writing-supplies.svg',
  planners: '/images/products/default-planners.svg',
};
const STATUSES = ['New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'];

let categories = [];
let products = [];
let codes = [];
const adminMessage = () => document.getElementById('admin-message');

/** "12.5" -> 1250 bani (null if invalid) */
function ronInputToBani(text) {
  const value = String(text).trim();
  if (!/^\d+([.,]\d{1,2})?$/.test(value)) return null;
  const [lei, bani = ''] = value.replace(',', '.').split('.');
  return Number(lei) * 100 + Number(bani.padEnd(2, '0'));
}

// ---------- Tabs ----------
function showTab(name) {
  document.querySelectorAll('.admin-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('[data-panel]').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== name));
  adminMessage().innerHTML = '';
  history.replaceState(null, '', '#' + name);
}

// ---------- Dashboard numbers ----------
async function loadStats() {
  const s = await api('/api/admin/stats');
  document.getElementById('stats').innerHTML = `
    <div class="stat"><strong>${s.products}</strong><span>Products</span></div>
    <div class="stat"><strong>${s.out_of_stock}</strong><span>Out of stock</span></div>
    <div class="stat"><strong>${s.orders}</strong><span>Orders</span></div>
    <div class="stat"><strong>${s.new_orders}</strong><span>New orders</span></div>
    <div class="stat"><strong>${formatPrice(s.revenue_bani)}</strong><span>Revenue (not cancelled)</span></div>`;
}

// ---------- Products ----------
async function loadProducts() {
  products = (await api('/api/products?sort=newest')).products;
  document.getElementById('products-table').innerHTML = products.map((p) => `
    <tr>
      <td><img class="admin-thumb" src="${escapeHtml(p.image)}" alt=""></td>
      <td><a href="/product.html?id=${p.id}">${escapeHtml(p.name)}</a><br><span class="muted small">Added ${formatDate(p.created_at, false)}</span></td>
      <td>${escapeHtml(p.category_name)}</td>
      <td class="num">${formatPrice(p.price_bani)}${p.discount_percent ? `<br><span class="small price-sale">-${p.discount_percent}% (was ${formatPrice(p.previous_price_bani)})</span>` : ''}</td>
      <td class="num ${p.stock === 0 ? 'stock-out' : ''}">${p.stock}</td>
      <td><div class="admin-actions">
        <button class="btn btn-outline btn-small" data-edit-product="${p.id}">Edit</button>
        <button class="btn btn-danger btn-small" data-delete-product="${p.id}">Delete</button>
      </div></td>
    </tr>`).join('');
}

function openProductForm(product) {
  const form = document.getElementById('product-form');
  form.reset();
  document.getElementById('product-form-message').innerHTML = '';
  document.getElementById('product-form-title').textContent = product ? `Edit: ${product.name}` : 'Add product';
  form.elements.id.value = product ? product.id : '';
  form.elements.name.value = product ? product.name : '';
  form.elements.category_id.value = product ? product.category_id : categories[0].id;
  form.elements.price.value = product ? (product.price_bani / 100).toFixed(2) : '';
  form.elements.stock.value = product ? product.stock : '';
  form.elements.description.value = product ? product.description : '';
  const image = product ? product.image : DEFAULT_IMAGES[categories[0].slug];
  setProductImage(image, Boolean(product));
  form.classList.remove('hidden');
  form.scrollIntoView({ behavior: 'smooth' });
  form.elements.name.focus();
}

/** custom = true when the image was chosen (uploaded or existing), so a category change does not replace it */
function setProductImage(path, custom) {
  document.getElementById('p-image').value = path;
  document.getElementById('p-image').dataset.custom = custom ? '1' : '';
  document.getElementById('p-image-preview').src = path;
}

async function uploadImage(file) {
  const data = new FormData();
  data.append('image', file);
  const { image } = await api('/api/admin/uploads', { method: 'POST', body: data });
  setProductImage(image, true);
}

async function saveProduct(event) {
  event.preventDefault();
  const form = event.target;
  const message = document.getElementById('product-form-message');
  const priceBani = ronInputToBani(form.elements.price.value);
  const stock = Number(form.elements.stock.value);
  const errors = [];
  if (form.elements.name.value.trim().length < 2) errors.push('Please enter a product name.');
  if (form.elements.description.value.trim().length < 10) errors.push('The description needs at least 10 characters.');
  if (!priceBani) errors.push('Please enter a valid price, e.g. 19.99.');
  if (form.elements.stock.value === '' || !Number.isInteger(stock) || stock < 0) errors.push('Stock must be a whole number (0 or more).');
  if (errors.length) return showError(message, Object.assign(new Error('Please correct the form:'), { details: errors }));

  const body = {
    name: form.elements.name.value,
    category_id: Number(form.elements.category_id.value),
    price_bani: priceBani,
    stock,
    description: form.elements.description.value,
    image: form.elements.image.value,
  };
  const id = form.elements.id.value;
  try {
    await api(id ? `/api/products/${id}` : '/api/products', { method: id ? 'PUT' : 'POST', body });
    form.classList.add('hidden');
    adminMessage().innerHTML = `<div class="alert alert-success">Product "${escapeHtml(body.name)}" was saved.</div>`;
    await Promise.all([loadProducts(), loadStats()]);
  } catch (error) {
    showError(message, error);
  }
}

async function deleteProduct(id) {
  const product = products.find((p) => p.id === id);
  if (!confirm(`Delete "${product.name}"? Existing orders keep their copy of the product name and price.`)) return;
  try {
    await api(`/api/products/${id}`, { method: 'DELETE' });
    adminMessage().innerHTML = `<div class="alert alert-success">Product "${escapeHtml(product.name)}" was deleted.</div>`;
    await Promise.all([loadProducts(), loadStats()]);
  } catch (error) {
    showError(adminMessage(), error);
  }
}

// ---------- Orders ----------
let orders = [];

async function loadOrders() {
  const status = document.getElementById('order-status-filter').value;
  orders = (await api('/api/admin/orders' + (status ? '?status=' + encodeURIComponent(status) : ''))).orders;
  document.getElementById('orders-table').innerHTML = orders.length ? orders.map((o) => `
    <tr>
      <td><strong>${escapeHtml(o.order_number)}</strong><br><span class="muted small">${o.items.reduce((s, i) => s + i.quantity, 0)} item(s)</span></td>
      <td>${formatDate(o.created_at)}</td>
      <td>${escapeHtml(o.customer_name)}<br><span class="muted small">${escapeHtml(o.email)}</span></td>
      <td class="num">${formatPrice(o.total_bani)}</td>
      <td>
        <label class="visually-hidden" for="status-${o.id}">Status</label>
        <select id="status-${o.id}" data-order-status="${escapeHtml(o.order_number)}" style="width:auto">
          ${STATUSES.map((s) => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      </td>
      <td><button class="btn btn-outline btn-small" data-view-order="${escapeHtml(o.order_number)}">Details</button></td>
    </tr>`).join('') : '<tr><td colspan="6" class="muted">No orders with this status.</td></tr>';
}

function showOrderDetails(orderNumber) {
  const o = orders.find((order) => order.order_number === orderNumber);
  if (!o) return;
  document.getElementById('order-details').innerHTML = `
    <div class="panel" style="margin-bottom:20px">
      <div class="order-card-header">
        <div><h3 style="margin:0">Order ${escapeHtml(o.order_number)}</h3><span class="muted small">${formatDate(o.created_at)}</span></div>
        <div><span class="status status-${escapeHtml(o.status)}">${escapeHtml(o.status)}</span>
          <button class="btn btn-outline btn-small" id="close-order">Close</button></div>
      </div>
      <div class="details-grid">
        <dl>
          <dt>Customer</dt><dd>${escapeHtml(o.customer_name)}</dd>
          <dt>Phone / email</dt><dd>${escapeHtml(o.phone)} · ${escapeHtml(o.email)}</dd>
          <dt>Address</dt><dd>${escapeHtml(o.address)}</dd>
        </dl>
        <dl>
          <dt>Delivery</dt><dd>${escapeHtml(o.delivery_label)}</dd>
          <dt>Payment</dt><dd>${escapeHtml(o.payment_label)}</dd>
          <dt>Last update</dt><dd>${formatDate(o.updated_at)}</dd>
        </dl>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Product</th><th class="num">Unit price</th><th class="num">Qty</th><th class="num">Total</th></tr></thead>
        <tbody>${o.items.map((i) => `<tr><td>${escapeHtml(i.product_name)}${i.product_id ? '' : ' <span class="muted small">(deleted product)</span>'}</td>
          <td class="num">${formatPrice(i.unit_price_bani)}</td><td class="num">${i.quantity}</td><td class="num">${formatPrice(i.line_total_bani)}</td></tr>`).join('')}</tbody>
      </table></div>
      <div style="max-width:340px;margin-left:auto;margin-top:10px">
        <div class="summary-row"><span>Subtotal</span><span>${formatPrice(o.subtotal_bani)}</span></div>
        ${o.discount_bani ? `<div class="summary-row discount"><span>Discount (${escapeHtml(o.discount_code)})</span><span>−${formatPrice(o.discount_bani)}</span></div>` : ''}
        <div class="summary-row"><span>Delivery</span><span>${o.shipping_bani ? formatPrice(o.shipping_bani) : 'Free'}</span></div>
        <div class="summary-row total"><span>Total</span><span>${formatPrice(o.total_bani)}</span></div>
      </div>
    </div>`;
  document.getElementById('close-order').addEventListener('click', () => { document.getElementById('order-details').innerHTML = ''; });
  document.getElementById('order-details').scrollIntoView({ behavior: 'smooth' });
}

async function changeOrderStatus(orderNumber, status) {
  try {
    await api(`/api/admin/orders/${encodeURIComponent(orderNumber)}/status`, { method: 'PATCH', body: { status } });
    showToast(`Order ${escapeHtml(orderNumber)} is now "${escapeHtml(status)}".`);
    const openDetails = document.getElementById('order-details').innerHTML !== '';
    await Promise.all([loadOrders(), loadStats()]);
    if (openDetails) showOrderDetails(orderNumber);
  } catch (error) {
    showError(adminMessage(), error);
  }
}

// ---------- Discount codes ----------
function codeStatus(c) {
  const today = new Date().toISOString().slice(0, 10);
  if (!c.is_active) return ['Inactive', 'Cancelled'];
  if (today < c.starts_at) return ['Scheduled', 'New'];
  if (today > c.expires_at) return ['Expired', 'Cancelled'];
  if (c.max_uses !== null && c.used_count >= c.max_uses) return ['Used up', 'Confirmed'];
  return ['Valid', 'Delivered'];
}

async function loadCodes() {
  codes = (await api('/api/admin/discount-codes')).discount_codes;
  document.getElementById('codes-table').innerHTML = codes.map((c) => {
    const [label, style] = codeStatus(c);
    return `<tr>
      <td><strong>${escapeHtml(c.code)}</strong></td>
      <td>${c.type === 'percent' ? c.value + '%' : formatPrice(c.value)}</td>
      <td class="small">${escapeHtml(c.starts_at)} → ${escapeHtml(c.expires_at)}</td>
      <td class="num">${c.used_count} / ${c.max_uses === null ? '∞' : c.max_uses}</td>
      <td><span class="status status-${style}">${label}</span></td>
      <td><div class="admin-actions">
        <button class="btn btn-outline btn-small" data-edit-code="${c.id}">Edit</button>
        <button class="btn btn-outline btn-small" data-toggle-code="${c.id}">${c.is_active ? 'Deactivate' : 'Activate'}</button>
        <button class="btn btn-danger btn-small" data-delete-code="${c.id}">Delete</button>
      </div></td>
    </tr>`;
  }).join('');
}

function updateValueLabel() {
  const type = document.getElementById('c-type').value;
  document.getElementById('c-value-label').textContent = type === 'percent' ? 'Value (%) *' : 'Value (RON) *';
  document.getElementById('c-value').step = type === 'percent' ? '1' : '0.01';
}

function openCodeForm(code) {
  const form = document.getElementById('code-form');
  form.reset();
  document.getElementById('code-form-message').innerHTML = '';
  document.getElementById('code-form-title').textContent = code ? `Edit: ${code.code}` : 'Add discount code';
  const today = new Date().toISOString().slice(0, 10);
  form.elements.id.value = code ? code.id : '';
  form.elements.code.value = code ? code.code : '';
  form.elements.type.value = code ? code.type : 'percent';
  form.elements.value.value = code ? (code.type === 'percent' ? code.value : (code.value / 100).toFixed(2)) : '';
  form.elements.max_uses.value = code && code.max_uses !== null ? code.max_uses : '';
  form.elements.starts_at.value = code ? code.starts_at : today;
  form.elements.expires_at.value = code ? code.expires_at : '';
  form.elements.is_active.checked = code ? Boolean(code.is_active) : true;
  updateValueLabel();
  form.classList.remove('hidden');
  form.elements.code.focus();
}

function codeBody(c) {
  return { code: c.code, type: c.type, value: c.value, starts_at: c.starts_at, expires_at: c.expires_at, max_uses: c.max_uses, is_active: Boolean(c.is_active) };
}

async function saveCode(event) {
  event.preventDefault();
  const form = event.target;
  const type = form.elements.type.value;
  const value = type === 'percent' ? Number(form.elements.value.value) : ronInputToBani(form.elements.value.value);
  const body = {
    code: form.elements.code.value.trim().toUpperCase(),
    type,
    value: Number.isFinite(value) ? value : null,
    starts_at: form.elements.starts_at.value,
    expires_at: form.elements.expires_at.value,
    max_uses: form.elements.max_uses.value === '' ? null : Number(form.elements.max_uses.value),
    is_active: form.elements.is_active.checked,
  };
  const id = form.elements.id.value;
  try {
    await api(id ? `/api/admin/discount-codes/${id}` : '/api/admin/discount-codes', { method: id ? 'PUT' : 'POST', body });
    form.classList.add('hidden');
    adminMessage().innerHTML = `<div class="alert alert-success">Discount code ${escapeHtml(body.code)} was saved.</div>`;
    loadCodes();
  } catch (error) {
    showError(document.getElementById('code-form-message'), error);
  }
}

async function toggleCode(id) {
  const code = codes.find((c) => c.id === id);
  try {
    await api(`/api/admin/discount-codes/${id}`, { method: 'PUT', body: { ...codeBody(code), is_active: !code.is_active } });
    loadCodes();
  } catch (error) {
    showError(adminMessage(), error);
  }
}

async function deleteCode(id) {
  const code = codes.find((c) => c.id === id);
  if (!confirm(`Delete the discount code ${code.code}?`)) return;
  try {
    await api(`/api/admin/discount-codes/${id}`, { method: 'DELETE' });
    loadCodes();
  } catch (error) {
    showError(adminMessage(), error);
  }
}

// ---------- JSON import ----------
async function importFile(event) {
  event.preventDefault();
  const result = document.getElementById('import-result');
  const file = document.getElementById('import-file').files[0];
  if (!file) return showError(result, new Error('Please choose a JSON file.'));
  const data = new FormData();
  data.append('file', file);
  result.innerHTML = '<p class="muted">Importing…</p>';
  try {
    const summary = await api('/api/admin/import', { method: 'POST', body: data });
    result.innerHTML = `
      <div class="alert ${summary.imported > 0 ? 'alert-success' : 'alert-warning'}">
        <strong>Import finished:</strong> ${summary.total} products in the file, ${summary.imported} imported, ${summary.skipped} skipped.
      </div>
      <ul class="import-results">
        ${summary.results.map((r) => `<li class="${r.status === 'imported' ? 'import-ok' : 'import-error'}">
          #${r.index} ${escapeHtml(r.name || '(no name)')}: ${r.status === 'imported' ? 'imported ✓' : 'skipped'}
          ${r.errors.length ? '<ul>' + r.errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('') + '</ul>' : ''}</li>`).join('')}
      </ul>`;
    if (summary.imported > 0) await Promise.all([loadProducts(), loadStats()]);
  } catch (error) {
    showError(result, error);
  }
}

// ---------- Start ----------
document.addEventListener('DOMContentLoaded', async () => {
  document.querySelector('.admin-tabs').addEventListener('click', (event) => {
    const button = event.target.closest('[data-tab]');
    if (button) showTab(button.dataset.tab);
  });
  const initialTab = location.hash.slice(1);
  if (['products', 'orders', 'codes', 'import'].includes(initialTab)) showTab(initialTab);

  try {
    categories = (await api('/api/categories')).categories;
    document.getElementById('p-category').innerHTML = categories
      .map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
    await Promise.all([loadStats(), loadProducts(), loadOrders(), loadCodes()]);
  } catch (error) {
    showError(adminMessage(), error);
  }

  // Products
  document.getElementById('new-product').addEventListener('click', () => openProductForm(null));
  document.getElementById('cancel-product').addEventListener('click', () => document.getElementById('product-form').classList.add('hidden'));
  document.getElementById('product-form').addEventListener('submit', saveProduct);
  document.getElementById('p-category').addEventListener('change', (event) => {
    if (!document.getElementById('p-image').dataset.custom) {
      const category = categories.find((c) => c.id === Number(event.target.value));
      setProductImage(DEFAULT_IMAGES[category.slug], false);
    }
  });
  document.getElementById('p-image-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      await uploadImage(file);
    } catch (error) {
      event.target.value = '';
      showError(document.getElementById('product-form-message'), error);
    }
  });
  document.getElementById('products-table').addEventListener('click', (event) => {
    const edit = event.target.closest('[data-edit-product]');
    const del = event.target.closest('[data-delete-product]');
    if (edit) openProductForm(products.find((p) => p.id === Number(edit.dataset.editProduct)));
    if (del) deleteProduct(Number(del.dataset.deleteProduct));
  });

  // Orders
  document.getElementById('order-status-filter').addEventListener('change', () => loadOrders().catch((e) => showError(adminMessage(), e)));
  document.getElementById('orders-table').addEventListener('change', (event) => {
    const select = event.target.closest('[data-order-status]');
    if (select) changeOrderStatus(select.dataset.orderStatus, select.value);
  });
  document.getElementById('orders-table').addEventListener('click', (event) => {
    const button = event.target.closest('[data-view-order]');
    if (button) showOrderDetails(button.dataset.viewOrder);
  });

  // Discount codes
  document.getElementById('new-code').addEventListener('click', () => openCodeForm(null));
  document.getElementById('cancel-code').addEventListener('click', () => document.getElementById('code-form').classList.add('hidden'));
  document.getElementById('code-form').addEventListener('submit', saveCode);
  document.getElementById('c-type').addEventListener('change', updateValueLabel);
  document.getElementById('codes-table').addEventListener('click', (event) => {
    const edit = event.target.closest('[data-edit-code]');
    const toggle = event.target.closest('[data-toggle-code]');
    const del = event.target.closest('[data-delete-code]');
    if (edit) openCodeForm(codes.find((c) => c.id === Number(edit.dataset.editCode)));
    if (toggle) toggleCode(Number(toggle.dataset.toggleCode));
    if (del) deleteCode(Number(del.dataset.deleteCode));
  });

  // Import
  document.getElementById('import-form').addEventListener('submit', importFile);
});
