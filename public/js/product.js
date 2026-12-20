// Product details page + A6 recommendations (similar products from the same category).

function renderProduct(product) {
  document.title = `${product.name} – Paperly`;
  document.getElementById('breadcrumb').innerHTML = `<a href="/">Home</a> / <a href="/catalog.html">Shop</a> /
    <a href="/catalog.html?category=${encodeURIComponent(product.category_slug)}">${escapeHtml(product.category_name)}</a> /
    <span>${escapeHtml(product.name)}</span>`;

  const discountNote = product.previous_price_bani
    ? `<p class="omnibus-note">-${product.discount_percent}% compared to ${formatPrice(product.previous_price_bani)},
       the lowest price of this product in the 30 days before the discount.</p>`
    : '';
  const maxQuantity = Math.min(product.stock, 99);

  document.getElementById('product-detail').innerHTML = `
    <div class="product-detail">
      <div class="product-detail-image">
        <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" width="800" height="800">
        ${product.discount_percent ? `<span class="badge">-${product.discount_percent}%</span>` : ''}
      </div>
      <div>
        <span class="muted small">${escapeHtml(product.category_name)}</span>
        <h1>${escapeHtml(product.name)}</h1>
        <div class="price-block">${priceHtml(product)}</div>
        <p class="price-note">Price includes VAT (21%).</p>
        ${discountNote}
        <p>${stockHtml(product)}${product.stock > 0 ? ` <span class="muted small">(${product.stock} available)</span>` : ''}</p>
        <p>${escapeHtml(product.description)}</p>
        ${product.stock > 0 ? `
          <div class="buy-box">
            <div class="field">
              <label for="quantity">Quantity</label>
              <input type="number" id="quantity" value="1" min="1" max="${maxQuantity}">
            </div>
            <button class="btn" data-add-to-cart="${product.id}" data-stock="${product.stock}"
                    data-name="${escapeHtml(product.name)}" data-quantity-input="#quantity">Add to cart</button>
          </div>` : `
          <div class="alert alert-warning">This product is currently out of stock and cannot be ordered.</div>
          <button class="btn" disabled>Add to cart</button>`}
        <ul class="product-facts">
          <li><span class="muted">Product code</span><span>PAP-${String(product.id).padStart(4, '0')}</span></li>
          <li><span class="muted">Delivery</span><span>Courier or parcel locker, free from 250 RON</span></li>
          <li><span class="muted">Returns</span><span><a href="/returns.html">14-day withdrawal right</a></span></li>
        </ul>
      </div>
    </div>`;

  // Keep the quantity field inside 1..stock
  const quantityInput = document.getElementById('quantity');
  if (quantityInput) {
    quantityInput.addEventListener('change', () => {
      const value = parseInt(quantityInput.value, 10) || 1;
      quantityInput.value = Math.min(Math.max(value, 1), maxQuantity);
    });
  }
}

async function loadRecommendations(productId) {
  const { products } = await api(`/api/products/${productId}/recommendations`);
  if (products.length === 0) return;
  document.getElementById('recommendations').innerHTML = products.map(productCardHtml).join('');
  document.getElementById('recommendations-section').classList.remove('hidden');
}

document.addEventListener('DOMContentLoaded', async () => {
  const id = parseInt(getQueryParam('id'), 10);
  const message = document.getElementById('product-message');
  if (!id) {
    message.innerHTML = '<div class="alert alert-error">No product selected. <a href="/catalog.html">Browse the shop</a>.</div>';
    return;
  }
  try {
    const { product } = await api('/api/products/' + id);
    renderProduct(product);
    rememberViewedProduct(product.id); // only works after cookie consent
    loadRecommendations(product.id).catch(() => {});
  } catch (error) {
    if (error.status === 404) {
      message.innerHTML = '<div class="empty-state"><h1>Product not found</h1><p class="muted">This product does not exist or was removed.</p><a class="btn" href="/catalog.html">Back to the shop</a></div>';
    } else {
      showError(message, error);
    }
  }
});
