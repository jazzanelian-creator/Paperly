// Homepage: categories, featured products and (with cookie consent) recently viewed products.

const CATEGORY_IMAGES = {
  notebooks: '/images/products/a5-notebook.svg',
  'writing-supplies': '/images/products/fountain-pen.svg',
  planners: '/images/products/daily-planner.svg',
};

async function loadCategories() {
  const { categories } = await api('/api/categories');
  document.getElementById('category-list').innerHTML = categories.map((c) => `
    <a class="category-card" href="/catalog.html?category=${encodeURIComponent(c.slug)}">
      <img src="${CATEGORY_IMAGES[c.slug] || '/images/products/default-notebooks.svg'}" alt="" width="88" height="88">
      <div>
        <h3>${escapeHtml(c.name)}</h3>
        <p>${escapeHtml(c.description)}</p>
        <p>${c.product_count} products</p>
      </div>
    </a>`).join('');
}

// Featured = discounted products first, then the newest products that are in stock (max 8).
async function loadFeatured() {
  const { products } = await api('/api/products?sort=newest');
  const discounted = products.filter((p) => p.discount_percent && p.in_stock);
  const others = products.filter((p) => !p.discount_percent && p.in_stock);
  const featured = [...discounted, ...others].slice(0, 8);
  document.getElementById('featured-products').innerHTML = featured.map(productCardHtml).join('');
}

async function loadRecentlyViewed() {
  const section = document.getElementById('recent-section');
  const ids = getRecentlyViewed();
  if (ids.length === 0) {
    section.classList.add('hidden');
    return;
  }
  const { products } = await api('/api/products?ids=' + ids.join(','));
  // keep the order in which they were viewed
  const ordered = ids.map((id) => products.find((p) => p.id === id)).filter(Boolean);
  document.getElementById('recent-products').innerHTML = ordered.map(productCardHtml).join('');
  section.classList.toggle('hidden', ordered.length === 0);
}

document.addEventListener('DOMContentLoaded', () => {
  loadCategories().catch((error) => showError(document.getElementById('category-list'), error));
  loadFeatured().catch((error) => showError(document.getElementById('featured-products'), error));
  loadRecentlyViewed().catch(() => {});
  document.addEventListener('consentchange', () => loadRecentlyViewed().catch(() => {}));
});
