// Order confirmation / order details page (only the owner or an administrator can load the order).

function orderItemsTable(order) {
  return `
    <div class="table-wrap"><table>
      <thead><tr><th>Product</th><th class="num">Unit price</th><th class="num">Qty</th><th class="num">Total</th></tr></thead>
      <tbody>
        ${order.items.map((i) => `<tr>
          <td>${i.product_id ? `<a href="/product.html?id=${i.product_id}">${escapeHtml(i.product_name)}</a>` : escapeHtml(i.product_name)}</td>
          <td class="num">${formatPrice(i.unit_price_bani)}</td><td class="num">${i.quantity}</td>
          <td class="num">${formatPrice(i.line_total_bani)}</td></tr>`).join('')}
      </tbody>
    </table></div>
    <div style="max-width:360px;margin-left:auto;margin-top:12px">
      <div class="summary-row"><span>Subtotal</span><span>${formatPrice(order.subtotal_bani)}</span></div>
      ${order.discount_bani ? `<div class="summary-row discount"><span>Discount (${escapeHtml(order.discount_code)})</span><span>−${formatPrice(order.discount_bani)}</span></div>` : ''}
      <div class="summary-row"><span>Delivery</span><span>${order.shipping_bani ? formatPrice(order.shipping_bani) : 'Free'}</span></div>
      <div class="summary-row total"><span>Total</span><span>${formatPrice(order.total_bani)}</span></div>
      <p class="price-note" style="text-align:right">VAT (21%) included</p>
    </div>`;
}

document.addEventListener('DOMContentLoaded', async () => {
  const number = getQueryParam('number');
  const isNew = getQueryParam('new') === '1';
  const content = document.getElementById('order-content');
  if (!number) {
    content.innerHTML = '<div class="alert alert-error">No order selected.</div>';
    return;
  }
  try {
    const { order } = await api('/api/orders/' + encodeURIComponent(number));
    document.title = `Order ${order.order_number} – Paperly`;
    content.innerHTML = `
      ${isNew ? `<div class="panel confirmation-hero">
          <h1>Thank you for your order!</h1>
          <p>Your order was received and saved. Your order number is:</p>
          <p class="order-number">${escapeHtml(order.order_number)}</p>
          <p class="muted small">You can follow its status at any time in <a href="/my-orders.html">My orders</a>.</p>
        </div>` : `<h1>Order ${escapeHtml(order.order_number)}</h1>`}
      <div class="panel" style="margin-bottom:20px">
        <div class="order-card-header">
          <h2 style="margin:0">Order summary</h2>
          <span class="status status-${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>
        </div>
        ${orderItemsTable(order)}
      </div>
      <div class="panel details-grid">
        <dl>
          <dt>Order number</dt><dd>${escapeHtml(order.order_number)}</dd>
          <dt>Order date</dt><dd>${formatDate(order.created_at)}</dd>
          <dt>Status</dt><dd>${escapeHtml(order.status)} (last update ${formatDate(order.updated_at)})</dd>
          <dt>Payment</dt><dd>${escapeHtml(order.payment_label)}</dd>
        </dl>
        <dl>
          <dt>Name</dt><dd>${escapeHtml(order.customer_name)}</dd>
          <dt>Phone / email</dt><dd>${escapeHtml(order.phone)} · ${escapeHtml(order.email)}</dd>
          <dt>Delivery address</dt><dd>${escapeHtml(order.address)}</dd>
          <dt>Delivery method</dt><dd>${escapeHtml(order.delivery_label)}</dd>
        </dl>
      </div>
      <p style="margin-top:20px"><a class="btn btn-outline" href="/my-orders.html">All my orders</a> <a class="btn" href="/catalog.html">Continue shopping</a></p>`;
  } catch (error) {
    if (error.status === 401) {
      window.location.href = '/login.html?next=' + encodeURIComponent(location.pathname + location.search);
      return;
    }
    showError(content, error);
  }
});
