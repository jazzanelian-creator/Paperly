// Cart page. Quantities live in localStorage; prices, stock and totals come from the server (/api/orders/quote).

function renderEmptyCart() {
  document.getElementById('cart-content').innerHTML = `
    <div class="empty-state" style="grid-column:1/-1">
      <h2>Your cart is empty</h2>
      <p class="muted">Browse our notebooks, writing supplies and planners.</p>
      <a class="btn" href="/catalog.html">Go to the shop</a>
    </div>`;
}

async function renderCart() {
  const message = document.getElementById('cart-message');
  if (getCart().length === 0) return renderEmptyCart();

  let quote;
  try {
    quote = await api('/api/orders/quote', { method: 'POST', body: { items: cartForApi() } });
  } catch (error) {
    return showError(message, error);
  }

  // Fix the stored cart automatically: remove deleted products, lower quantities above the stock.
  const notices = [];
  for (const problem of quote.problems) {
    const line = quote.lines.find((l) => l.product_id === problem.product_id);
    if (!line) {
      removeFromCart(problem.product_id);
      notices.push(problem.message);
    } else if (line.stock > 0 && line.quantity > line.stock) {
      setCartQuantity(line.product_id, line.stock);
      notices.push(`The quantity of ${line.name} was reduced to the available stock (${line.stock}).`);
    }
  }
  if (notices.length > 0) {
    // Recalculate with the corrected cart and show what changed
    await renderCart();
    message.innerHTML = '<div class="alert alert-warning">' + notices.map(escapeHtml).join('<br>') + '</div>';
    return;
  }

  const outOfStock = quote.lines.filter((l) => l.stock === 0);
  document.getElementById('cart-items').innerHTML = quote.lines.map((line) => `
    <div class="cart-item" data-product-id="${line.product_id}">
      <a href="/product.html?id=${line.product_id}"><img src="${escapeHtml(line.image)}" alt="${escapeHtml(line.name)}"></a>
      <div>
        <h3><a href="/product.html?id=${line.product_id}">${escapeHtml(line.name)}</a></h3>
        <div class="muted small">${formatPrice(line.unit_price_bani)} each</div>
        ${line.stock === 0 ? '<div class="item-problem">Out of stock – please remove it to continue.</div>' : ''}
        <div class="cart-item-actions">
          <div class="qty" aria-label="Quantity">
            <button type="button" data-action="decrease" aria-label="Decrease quantity" ${line.quantity <= 1 ? 'disabled' : ''}>−</button>
            <span>${line.quantity}</span>
            <button type="button" data-action="increase" aria-label="Increase quantity" ${line.quantity >= Math.min(line.stock, 99) ? 'disabled' : ''}>+</button>
          </div>
          <button type="button" class="link-button small" data-action="remove">Remove</button>
          ${line.quantity >= line.stock && line.stock > 0 ? `<span class="muted small">Max. available: ${line.stock}</span>` : ''}
        </div>
      </div>
      <div class="cart-item-total">${formatPrice(line.line_total_bani)}</div>
    </div>`).join('');

  const itemCount = quote.lines.reduce((sum, l) => sum + l.quantity, 0);
  const user = await getCurrentUser();
  const checkoutButton = outOfStock.length > 0
    ? '<button class="btn btn-block" disabled>Remove unavailable products to continue</button>'
    : user
      ? '<a class="btn btn-block" href="/checkout.html">Proceed to checkout</a>'
      : '<a class="btn btn-block" href="/login.html?next=/checkout.html">Log in to checkout</a><p class="small muted" style="margin-bottom:0">An account is needed so you can follow your order in "My orders".</p>';

  document.getElementById('cart-summary').innerHTML = `
    <h2>Summary</h2>
    <div class="summary-row"><span>Products (${itemCount})</span><span>${formatPrice(quote.subtotal_bani)}</span></div>
    <div class="summary-row"><span>Subtotal</span><span>${formatPrice(quote.subtotal_bani)}</span></div>
    <div class="summary-row muted small"><span>Delivery</span><span>chosen at checkout</span></div>
    <div class="summary-row total"><span>Total</span><span>${formatPrice(quote.total_bani)}</span></div>
    <p class="price-note">VAT included. Discount codes can be applied at checkout.</p>
    ${checkoutButton}
    <a class="btn btn-outline btn-block" href="/catalog.html" style="margin-top:8px">Continue shopping</a>`;
}

document.addEventListener('DOMContentLoaded', () => {
  renderCart();

  // One click handler for all + / − / Remove buttons (event delegation)
  document.getElementById('cart-content').addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const productId = Number(button.closest('[data-product-id]').dataset.productId);
    const item = getCart().find((i) => i.productId === productId);
    if (!item) return;

    if (button.dataset.action === 'increase') setCartQuantity(productId, item.quantity + 1);
    if (button.dataset.action === 'decrease') setCartQuantity(productId, Math.max(1, item.quantity - 1));
    if (button.dataset.action === 'remove') removeFromCart(productId);
    document.getElementById('cart-message').innerHTML = '';
    renderCart();
  });
});
