// "My orders": the logged-in customer's order history (the server only returns the user's own orders).

document.addEventListener('DOMContentLoaded', async () => {
  const list = document.getElementById('orders-list');
  try {
    const { orders } = await api('/api/orders');
    if (orders.length === 0) {
      list.innerHTML = '<div class="empty-state"><h2>No orders yet</h2><p class="muted">When you place an order, it will appear here.</p><a class="btn" href="/catalog.html">Start shopping</a></div>';
      return;
    }
    list.innerHTML = orders.map((order) => `
      <article class="order-card">
        <div class="order-card-header">
          <div>
            <h2 style="margin:0 0 4px;font-size:1.15rem">Order ${escapeHtml(order.order_number)}</h2>
            <span class="muted small">Placed on ${formatDate(order.created_at)}</span>
          </div>
          <span class="status status-${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>
        </div>
        <ul style="margin:0 0 10px;padding-left:20px">
          ${order.items.map((i) => `<li>${i.quantity} × ${escapeHtml(i.product_name)} <span class="muted">(${formatPrice(i.line_total_bani)})</span></li>`).join('')}
        </ul>
        <div class="order-card-header" style="margin:0;align-items:center">
          <strong>Total: ${formatPrice(order.total_bani)}</strong>
          <a class="btn btn-outline btn-small" href="/order.html?number=${encodeURIComponent(order.order_number)}">View details</a>
        </div>
      </article>`).join('');
  } catch (error) {
    if (error.status === 401) {
      window.location.href = '/login.html?next=/my-orders.html';
      return;
    }
    showError(list, error);
  }
});
