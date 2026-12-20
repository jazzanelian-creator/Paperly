// Catalog page: listing by category, search, price filters and sorting.
// The filters are kept in the URL (e.g. ?category=notebooks&sort=price_asc) so links can be shared and Back works.

const FILTER_FIELDS = ['search', 'category', 'minPrice', 'maxPrice', 'sort'];
let categories = [];

/** Reads the filters from the URL and fills the form. */
function filtersFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const filters = {};
  for (const field of FILTER_FIELDS) {
    filters[field] = params.get(field) || '';
    const input = document.getElementById(field);
    if (input) input.value = filters[field] || (field === 'sort' ? 'name' : '');
  }
  return filters;
}

function renderCategoryTabs(activeSlug) {
  const tab = (slug, name) => {
    const params = new URLSearchParams(window.location.search);
    if (slug) params.set('category', slug); else params.delete('category');
    return `<a href="?${params}" class="${activeSlug === slug ? 'active' : ''}">${escapeHtml(name)}</a>`;
  };
  document.getElementById('category-tabs').innerHTML =
    tab('', 'All') + categories.map((c) => tab(c.slug, c.name)).join('');
}

async function loadProducts() {
  const filters = filtersFromUrl();
  const message = document.getElementById('catalog-message');
  message.innerHTML = '';

  const active = categories.find((c) => c.slug === filters.category);
  document.getElementById('catalog-title').textContent = active ? active.name : (filters.search ? `Search: "${filters.search}"` : 'All products');
  document.title = (active ? active.name : 'Shop') + ' – Paperly';
  renderCategoryTabs(filters.category);

  if (filters.minPrice && filters.maxPrice && Number(filters.minPrice) > Number(filters.maxPrice)) {
    message.innerHTML = '<div class="alert alert-warning">The minimum price is higher than the maximum price.</div>';
  }

  const query = new URLSearchParams();
  for (const field of FILTER_FIELDS) if (filters[field]) query.set(field, filters[field]);

  try {
    const { products } = await api('/api/products?' + query);
    document.getElementById('result-count').textContent = `${products.length} product${products.length === 1 ? '' : 's'}`;
    document.getElementById('product-list').innerHTML = products.length
      ? products.map(productCardHtml).join('')
      : '<div class="empty-state" style="grid-column:1/-1"><h3>No products found</h3><p class="muted">Try another search term or remove some filters.</p></div>';
  } catch (error) {
    document.getElementById('product-list').innerHTML = '';
    showError(message, error);
  }
}

/** Writes the form values into the URL and reloads the list. */
function applyFilters() {
  const params = new URLSearchParams();
  for (const field of FILTER_FIELDS) {
    const value = document.getElementById(field).value.trim();
    if (value && !(field === 'sort' && value === 'name')) params.set(field, value);
  }
  history.pushState(null, '', '?' + params);
  loadProducts();
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    categories = (await api('/api/categories')).categories;
    document.getElementById('category').innerHTML += categories
      .map((c) => `<option value="${escapeHtml(c.slug)}">${escapeHtml(c.name)}</option>`).join('');
  } catch (error) {
    showError(document.getElementById('catalog-message'), error);
  }

  document.getElementById('filter-form').addEventListener('submit', (event) => {
    event.preventDefault();
    applyFilters();
  });
  document.getElementById('sort').addEventListener('change', applyFilters);
  document.getElementById('category').addEventListener('change', applyFilters);
  document.getElementById('reset-filters').addEventListener('click', () => {
    history.pushState(null, '', window.location.pathname);
    loadProducts();
  });
  // Category tab links: update without a full page reload
  document.getElementById('category-tabs').addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link) return;
    event.preventDefault();
    history.pushState(null, '', link.getAttribute('href'));
    loadProducts();
  });
  window.addEventListener('popstate', loadProducts);
  loadProducts();
});
