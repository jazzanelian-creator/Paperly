// Checkout page: delivery form, discount code, server-calculated totals, order placement.

let appliedCode = '';

function selectedDelivery() {
  const checked = document.querySelector('input[name="delivery_method"]:checked');
  return checked ? checked.value : '';
}

async function refreshSummary() {
  const quote = await api('/api/orders/quote', {
    method: 'POST',
    body: { items: cartForApi(), discount_code: appliedCode, delivery_method: selectedDelivery() || undefined },
  });

  const discountMessage = document.getElementById('discount-message');
  if (appliedCode && quote.discount_error) {
    discountMessage.innerHTML = `<span class="stock-out">${escapeHtml(quote.discount_error)}</span>`;
    appliedCode = '';
  } else if (quote.discount_code) {
    discountMessage.innerHTML = `<span class="stock-ok">Code <strong>${escapeHtml(quote.discount_code)}</strong> applied.</span>
      <button type="button" class="link-button" id="remove-code">Remove</button>`;
    document.getElementById('remove-code').addEventListener('click', () => {
      appliedCode = '';
      document.getElementById('discount_code').value = '';
      discountMessage.innerHTML = '';
      refreshSummary();
    });
  }

  const problems = quote.problems.length
    ? `<div class="alert alert-error">${quote.problems.map((p) => escapeHtml(p.message)).join('<br>')}<br><a href="/cart.html">Update your cart</a></div>`
    : '';
  document.getElementById('place-order').disabled = quote.problems.length > 0;

  document.getElementById('checkout-summary').innerHTML = `
    ${problems}
    <div class="summary-lines">
      ${quote.lines.map((l) => `<div class="summary-row"><span>${l.quantity} × ${escapeHtml(l.name)}</span><span>${formatPrice(l.line_total_bani)}</span></div>`).join('')}
    </div>
    <div class="summary-row"><span>Subtotal</span><span>${formatPrice(quote.subtotal_bani)}</span></div>
    ${quote.discount_bani ? `<div class="summary-row discount"><span>Discount (${escapeHtml(quote.discount_code)})</span><span>−${formatPrice(quote.discount_bani)}</span></div>` : ''}
    <div class="summary-row"><span>Delivery</span><span>${selectedDelivery() ? (quote.shipping_bani ? formatPrice(quote.shipping_bani) : 'Free') : 'choose a method'}</span></div>
    <div class="summary-row total"><span>Total</span><span>${formatPrice(quote.total_bani)}</span></div>
    <p class="price-note">Includes VAT (21%): ${formatPrice(quote.vat_included_bani)}</p>`;
}

/** Browser-side checks for a quick message. The server validates everything again. */
function validateForm(form) {
  const errors = [];
  const value = (name) => form.elements[name].value.trim();
  if (value('full_name').length < 3) errors.push('Please enter your full name.');
  const digits = value('phone').replace(/\D/g, '');
  if (!/^\+?[0-9 ]+$/.test(value('phone')) || digits.length < 10 || digits.length > 15) errors.push('Please enter a valid phone number (10-15 digits).');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value('email'))) errors.push('Please enter a valid email address.');
  if (value('address').length < 10) errors.push('Please enter the complete delivery address.');
  if (!selectedDelivery()) errors.push('Please choose a delivery method.');
  if (!form.querySelector('input[name="payment_method"]:checked')) errors.push('Please choose a payment method.');
  return errors;
}

document.addEventListener('DOMContentLoaded', async () => {
  const message = document.getElementById('checkout-message');
  if (getCart().length === 0) {
    document.getElementById('checkout-content').innerHTML = '<div class="empty-state" style="grid-column:1/-1"><h2>Your cart is empty</h2><a class="btn" href="/catalog.html">Go to the shop</a></div>';
    return;
  }
  const user = await getCurrentUser();
  if (!user) {
    window.location.href = '/login.html?next=/checkout.html';
    return;
  }

  const form = document.getElementById('checkout-form');
  form.elements.full_name.value = user.full_name;
  form.elements.email.value = user.email;

  // Delivery and payment options come from the server, so the fees shown are the ones that will be charged.
  const options = await api('/api/orders/options');
  document.getElementById('delivery-options').innerHTML = Object.entries(options.delivery_methods).map(([key, method], index) => `
    <label class="radio-option"><input type="radio" name="delivery_method" value="${key}" ${index === 0 ? 'checked' : ''}>
      <span>${escapeHtml(method.label)} – ${formatPrice(method.fee_bani)}<br>
      <span class="muted small">Free for orders from ${formatPrice(options.free_shipping_from_bani)}</span></span></label>`).join('');
  document.getElementById('payment-options').innerHTML = Object.entries(options.payment_methods).map(([key, method], index) => `
    <label class="radio-option"><input type="radio" name="payment_method" value="${key}" ${index === 0 ? 'checked' : ''}>
      <span>${escapeHtml(method.label)}<br><span class="muted small">You pay when you receive the parcel. No card details are needed online.</span></span></label>`).join('');
  document.getElementById('delivery-options').addEventListener('change', () => refreshSummary().catch((e) => showError(message, e)));

  refreshSummary().catch((error) => showError(message, error));

  document.getElementById('discount-form').addEventListener('submit', (event) => {
    event.preventDefault();
    appliedCode = document.getElementById('discount_code').value.trim();
    document.getElementById('discount-message').innerHTML = '';
    refreshSummary().catch((error) => showError(message, error));
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errors = validateForm(form);
    if (errors.length > 0) {
      showError(message, Object.assign(new Error('Please correct the form:'), { details: errors }));
      message.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const button = document.getElementById('place-order');
    button.disabled = true;
    button.textContent = 'Placing order…';
    try {
      const { order } = await api('/api/orders', {
        method: 'POST',
        body: {
          items: cartForApi(),
          full_name: form.elements.full_name.value,
          phone: form.elements.phone.value,
          email: form.elements.email.value,
          address: form.elements.address.value,
          delivery_method: selectedDelivery(),
          payment_method: form.querySelector('input[name="payment_method"]:checked').value,
          discount_code: appliedCode || undefined,
        },
      });
      clearCart(); // only after the server confirmed the order
      window.location.href = `/order.html?number=${encodeURIComponent(order.order_number)}&new=1`;
    } catch (error) {
      showError(message, error);
      message.scrollIntoView({ behavior: 'smooth' });
      button.disabled = false;
      button.textContent = 'Place order (payment on delivery)';
      refreshSummary().catch(() => {});
    }
  });
});
