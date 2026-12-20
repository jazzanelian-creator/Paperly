// Source of docs/openapi.json. Written as JavaScript so it can use small helpers and comments.
// Run "node scripts/openapi-source.js" after changing it to regenerate docs/openapi.json.
const fs = require('node:fs');
const path = require('node:path');

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema, description) => ({ description, content: { 'application/json': { schema } } });
const errorResponse = (description) => json(ref('Error'), description);
const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'integer' } };
const orderNumberParam = { name: 'orderNumber', in: 'path', required: true, schema: { type: 'string' }, example: 'PAP-DEMO-000001' };
const session = [{ sessionCookie: [] }];

const doc = {
  openapi: '3.0.3',
  info: {
    title: 'Paperly REST API',
    version: '1.0.0',
    description:
      'JSON REST API of Paperly, a fictional online stationery store (Electronic Commerce university project).\n\n'
      + '**Money:** all amounts are integers in *bani* (1 RON = 100 bani), VAT included. Example: `1999` = 19.99 RON.\n\n'
      + '**Authentication:** call `POST /api/auth/login`; the server sets an HttpOnly cookie `paperly_session` '
      + 'that the browser (and this page, "Try it out") sends automatically. Endpoints marked with a lock need it. '
      + 'Administrator endpoints return `401` when not logged in and `403` for customers.\n\n'
      + 'Demo customer account: `customer@paperly.test` / `Customer123!`. Administrator credentials are not published.',
  },
  servers: [{ url: '/', description: 'This server' }],
  tags: [
    { name: 'Auth', description: 'Registration, login and logout' },
    { name: 'Products', description: 'Catalog (public read, administrator write)' },
    { name: 'Orders', description: 'Checkout and the customer\'s own orders' },
    { name: 'Admin - Orders', description: 'Order management (administrators)' },
    { name: 'Admin - Discount codes', description: 'A8 discount code management (administrators)' },
    { name: 'Admin - Import and uploads', description: 'A11 JSON import and product images (administrators)' },
  ],
  components: {
    securitySchemes: {
      sessionCookie: { type: 'apiKey', in: 'cookie', name: 'paperly_session' },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: { error: { type: 'string' }, details: { type: 'array', items: { type: 'string' } } },
        example: { error: 'Invalid product data.', details: ['Price must be a positive amount (max 100,000 RON).'] },
      },
      User: {
        type: 'object',
        properties: { id: { type: 'integer' }, full_name: { type: 'string' }, email: { type: 'string' }, role: { type: 'string', enum: ['customer', 'admin'] } },
      },
      Category: {
        type: 'object',
        properties: { id: { type: 'integer' }, slug: { type: 'string' }, name: { type: 'string' }, description: { type: 'string' }, product_count: { type: 'integer' } },
      },
      Product: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 2 },
          name: { type: 'string', example: 'A5 Notebook' },
          description: { type: 'string' },
          image: { type: 'string', example: '/images/products/a5-notebook.svg' },
          price_bani: { type: 'integer', example: 1999, description: 'Current price, VAT included' },
          previous_price_bani: { type: 'integer', nullable: true, example: 2499, description: 'Lowest price of the 30 days before the current price (only when discounted)' },
          discount_percent: { type: 'integer', nullable: true, example: 20 },
          stock: { type: 'integer', example: 55 },
          in_stock: { type: 'boolean' },
          category_id: { type: 'integer' },
          category_slug: { type: 'string', example: 'notebooks' },
          category_name: { type: 'string', example: 'Notebooks' },
          created_at: { type: 'string', example: '2026-09-16 10:00:00' },
          updated_at: { type: 'string' },
        },
      },
      ProductInput: {
        type: 'object',
        required: ['name', 'description', 'category_id', 'price_bani', 'stock', 'image'],
        properties: {
          name: { type: 'string', minLength: 2, maxLength: 100, example: 'Kraft Notebook' },
          description: { type: 'string', minLength: 10, maxLength: 2000, example: 'Recycled kraft paper notebook with 80 plain sheets.' },
          category_id: { type: 'integer', example: 1 },
          price_bani: { type: 'integer', minimum: 1, maximum: 10000000, example: 2150 },
          stock: { type: 'integer', minimum: 0, maximum: 100000, example: 30 },
          image: { type: 'string', example: '/images/products/default-notebooks.svg', description: 'Path under /images/products/ or /uploads/' },
        },
      },
      CartItem: {
        type: 'object', required: ['product_id', 'quantity'],
        properties: { product_id: { type: 'integer', example: 1 }, quantity: { type: 'integer', minimum: 1, maximum: 99, example: 2 } },
      },
      Quote: {
        type: 'object',
        properties: {
          lines: { type: 'array', items: { type: 'object' } },
          problems: { type: 'array', items: { type: 'object', properties: { product_id: { type: 'integer' }, message: { type: 'string' } } } },
          subtotal_bani: { type: 'integer' },
          discount_code: { type: 'string', nullable: true },
          discount_bani: { type: 'integer' },
          discount_error: { type: 'string', nullable: true },
          shipping_bani: { type: 'integer' },
          total_bani: { type: 'integer' },
          vat_included_bani: { type: 'integer' },
        },
      },
      CheckoutInput: {
        type: 'object',
        required: ['items', 'full_name', 'phone', 'email', 'address', 'delivery_method', 'payment_method'],
        properties: {
          items: { type: 'array', items: ref('CartItem') },
          full_name: { type: 'string', example: 'Andrei Popescu' },
          phone: { type: 'string', example: '0712345678' },
          email: { type: 'string', example: 'customer@paperly.test' },
          address: { type: 'string', example: 'Strada Exemplului 12, Craiova, Dolj' },
          delivery_method: { type: 'string', enum: ['courier', 'locker'] },
          payment_method: { type: 'string', enum: ['cash_on_delivery'] },
          discount_code: { type: 'string', example: 'WELCOME10' },
        },
      },
      Order: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          order_number: { type: 'string', example: 'PAP-20261220-4F9A1C' },
          user_id: { type: 'integer' },
          customer_name: { type: 'string' }, phone: { type: 'string' }, email: { type: 'string' }, address: { type: 'string' },
          delivery_method: { type: 'string' }, delivery_label: { type: 'string' },
          payment_method: { type: 'string' }, payment_label: { type: 'string' },
          subtotal_bani: { type: 'integer' }, discount_code: { type: 'string', nullable: true }, discount_bani: { type: 'integer' },
          shipping_bani: { type: 'integer' }, total_bani: { type: 'integer' },
          status: { type: 'string', enum: ['New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'] },
          created_at: { type: 'string' }, updated_at: { type: 'string' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                product_id: { type: 'integer', nullable: true }, product_name: { type: 'string' },
                unit_price_bani: { type: 'integer' }, quantity: { type: 'integer' }, line_total_bani: { type: 'integer' },
              },
            },
          },
        },
      },
      DiscountCode: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, code: { type: 'string', example: 'WELCOME10' },
          type: { type: 'string', enum: ['percent', 'fixed'] },
          value: { type: 'integer', description: 'percent: 1-100; fixed: amount in bani', example: 10 },
          starts_at: { type: 'string', format: 'date' }, expires_at: { type: 'string', format: 'date' },
          max_uses: { type: 'integer', nullable: true }, used_count: { type: 'integer' },
          is_active: { type: 'integer', enum: [0, 1] }, created_at: { type: 'string' },
        },
      },
      DiscountCodeInput: {
        type: 'object', required: ['code', 'type', 'value', 'starts_at', 'expires_at'],
        properties: {
          code: { type: 'string', example: 'SPRING10' }, type: { type: 'string', enum: ['percent', 'fixed'] },
          value: { type: 'integer', example: 10 }, starts_at: { type: 'string', format: 'date', example: '2026-12-01' },
          expires_at: { type: 'string', format: 'date', example: '2027-03-31' },
          max_uses: { type: 'integer', nullable: true, example: 50 }, is_active: { type: 'boolean', example: true },
        },
      },
      ImportSummary: {
        type: 'object',
        properties: {
          total: { type: 'integer' }, imported: { type: 'integer' }, skipped: { type: 'integer' },
          results: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                index: { type: 'integer' }, name: { type: 'string', nullable: true },
                status: { type: 'string', enum: ['imported', 'error'] }, errors: { type: 'array', items: { type: 'string' } },
              },
            },
          },
        },
      },
    },
  },
  paths: {
    '/api/health': { get: { tags: ['Auth'], summary: 'Health check used by the hosting platform', responses: { 200: { description: '{"status":"ok"}' } } } },
    '/api/auth/register': {
      post: {
        tags: ['Auth'], summary: 'Register a customer account (always role "customer") and log in',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['full_name', 'email', 'password'], properties: { full_name: { type: 'string' }, email: { type: 'string' }, password: { type: 'string', minLength: 8 } } } } } },
        responses: { 201: json({ type: 'object', properties: { user: ref('User') } }, 'Account created, session cookie set'), 400: errorResponse('Validation error'), 409: errorResponse('Email already registered') },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'], summary: 'Log in',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', example: 'customer@paperly.test' }, password: { type: 'string', example: 'Customer123!' } } } } } },
        responses: { 200: json({ type: 'object', properties: { user: ref('User') } }, 'Logged in, session cookie set'), 401: errorResponse('Incorrect email or password'), 429: errorResponse('Too many failed attempts') },
      },
    },
    '/api/auth/logout': { post: { tags: ['Auth'], summary: 'Log out (deletes the session)', responses: { 200: { description: 'Logged out' } } } },
    '/api/auth/me': { get: { tags: ['Auth'], summary: 'Current user (null when not logged in)', responses: { 200: json({ type: 'object', properties: { user: { ...ref('User'), nullable: true } } }, 'Current user') } } },

    '/api/categories': { get: { tags: ['Products'], summary: 'List categories', responses: { 200: json({ type: 'object', properties: { categories: { type: 'array', items: ref('Category') } } }, 'Categories') } } },
    '/api/products': {
      get: {
        tags: ['Products'], summary: 'List products with search, filters and sorting',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Part of the product name' },
          { name: 'category', in: 'query', schema: { type: 'string', example: 'notebooks' }, description: 'Category slug' },
          { name: 'minPrice', in: 'query', schema: { type: 'number', example: 10 }, description: 'Minimum price in RON' },
          { name: 'maxPrice', in: 'query', schema: { type: 'number', example: 50 }, description: 'Maximum price in RON' },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['newest', 'price_asc', 'price_desc', 'name'] } },
          { name: 'ids', in: 'query', schema: { type: 'string', example: '1,2,3' }, description: 'Comma-separated product ids' },
          { name: 'limit', in: 'query', schema: { type: 'integer', maximum: 100 } },
        ],
        responses: { 200: json({ type: 'object', properties: { products: { type: 'array', items: ref('Product') } } }, 'Products'), 400: errorResponse('Invalid filter values') },
      },
      post: {
        tags: ['Products'], summary: 'Create a product (administrator)', security: session,
        requestBody: { required: true, content: { 'application/json': { schema: ref('ProductInput') } } },
        responses: { 201: json({ type: 'object', properties: { product: ref('Product') } }, 'Product created'), 400: errorResponse('Validation error'), 401: errorResponse('Not logged in'), 403: errorResponse('Not an administrator'), 409: errorResponse('Duplicate product name') },
      },
    },
    '/api/products/{id}': {
      get: { tags: ['Products'], summary: 'Get one product', parameters: [idParam], responses: { 200: json({ type: 'object', properties: { product: ref('Product') } }, 'Product'), 404: errorResponse('Not found') } },
      put: {
        tags: ['Products'], summary: 'Update a product (administrator). A price change is recorded in the price history.', security: session, parameters: [idParam],
        requestBody: { required: true, content: { 'application/json': { schema: ref('ProductInput') } } },
        responses: { 200: json({ type: 'object', properties: { product: ref('Product') } }, 'Updated product'), 400: errorResponse('Validation error'), 401: errorResponse('Not logged in'), 403: errorResponse('Not an administrator'), 404: errorResponse('Not found'), 409: errorResponse('Duplicate product name') },
      },
      delete: { tags: ['Products'], summary: 'Delete a product (administrator)', security: session, parameters: [idParam], responses: { 204: { description: 'Deleted' }, 401: errorResponse('Not logged in'), 403: errorResponse('Not an administrator'), 404: errorResponse('Not found') } },
    },
    '/api/products/{id}/recommendations': {
      get: { tags: ['Products'], summary: 'A6 - Similar products (same category, in stock first, closest price)', parameters: [idParam], responses: { 200: json({ type: 'object', properties: { products: { type: 'array', items: ref('Product') } } }, 'Recommendations'), 404: errorResponse('Not found') } },
    },

    '/api/orders/options': { get: { tags: ['Orders'], summary: 'Delivery and payment methods', responses: { 200: { description: 'Options' } } } },
    '/api/orders/quote': {
      post: {
        tags: ['Orders'], summary: 'Calculate cart totals on the server (prices, stock problems, discount code, shipping)',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['items'], properties: { items: { type: 'array', items: ref('CartItem') }, discount_code: { type: 'string', example: 'WELCOME10' }, delivery_method: { type: 'string', enum: ['courier', 'locker'] } } } } } },
        responses: { 200: json(ref('Quote'), 'Calculated totals'), 400: errorResponse('Invalid cart') },
      },
    },
    '/api/orders': {
      get: { tags: ['Orders'], summary: 'Orders of the logged-in user', security: session, responses: { 200: json({ type: 'object', properties: { orders: { type: 'array', items: ref('Order') } } }, 'Own orders'), 401: errorResponse('Not logged in') } },
      post: {
        tags: ['Orders'], summary: 'Place an order (checkout). Stock and discount usage are updated in one transaction.', security: session,
        requestBody: { required: true, content: { 'application/json': { schema: ref('CheckoutInput') } } },
        responses: { 201: json({ type: 'object', properties: { order: ref('Order') } }, 'Order created'), 400: errorResponse('Validation error or invalid discount code'), 401: errorResponse('Not logged in'), 409: errorResponse('Not enough stock') },
      },
    },
    '/api/orders/{orderNumber}': {
      get: { tags: ['Orders'], summary: 'One order (only the owner or an administrator)', security: session, parameters: [orderNumberParam], responses: { 200: json({ type: 'object', properties: { order: ref('Order') } }, 'Order'), 401: errorResponse('Not logged in'), 404: errorResponse('Not found or not your order') } },
    },

    '/api/admin/stats': { get: { tags: ['Admin - Orders'], summary: 'Dashboard numbers', security: session, responses: { 200: { description: 'Statistics' }, 401: errorResponse('Not logged in'), 403: errorResponse('Not an administrator') } } },
    '/api/admin/orders': {
      get: {
        tags: ['Admin - Orders'], summary: 'All orders', security: session,
        parameters: [{ name: 'status', in: 'query', schema: { type: 'string', enum: ['New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'] } }],
        responses: { 200: json({ type: 'object', properties: { orders: { type: 'array', items: ref('Order') } } }, 'Orders'), 401: errorResponse('Not logged in'), 403: errorResponse('Not an administrator') },
      },
    },
    '/api/admin/orders/{orderNumber}/status': {
      patch: {
        tags: ['Admin - Orders'], summary: 'Change the status of an order', security: session, parameters: [orderNumberParam],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'] } } } } } },
        responses: { 200: json({ type: 'object', properties: { order: ref('Order') } }, 'Updated order'), 400: errorResponse('Invalid status'), 401: errorResponse('Not logged in'), 403: errorResponse('Not an administrator'), 404: errorResponse('Not found') },
      },
    },
    '/api/admin/discount-codes': {
      get: { tags: ['Admin - Discount codes'], summary: 'List discount codes', security: session, responses: { 200: json({ type: 'object', properties: { discount_codes: { type: 'array', items: ref('DiscountCode') } } }, 'Codes'), 401: errorResponse('Not logged in'), 403: errorResponse('Not an administrator') } },
      post: { tags: ['Admin - Discount codes'], summary: 'Create a discount code', security: session, requestBody: { required: true, content: { 'application/json': { schema: ref('DiscountCodeInput') } } }, responses: { 201: json({ type: 'object', properties: { discount_code: ref('DiscountCode') } }, 'Created'), 400: errorResponse('Validation error'), 409: errorResponse('Code already exists') } },
    },
    '/api/admin/discount-codes/{id}': {
      put: { tags: ['Admin - Discount codes'], summary: 'Update a discount code', security: session, parameters: [idParam], requestBody: { required: true, content: { 'application/json': { schema: ref('DiscountCodeInput') } } }, responses: { 200: json({ type: 'object', properties: { discount_code: ref('DiscountCode') } }, 'Updated'), 400: errorResponse('Validation error'), 404: errorResponse('Not found'), 409: errorResponse('Code already exists') } },
      delete: { tags: ['Admin - Discount codes'], summary: 'Delete a discount code', security: session, parameters: [idParam], responses: { 204: { description: 'Deleted' }, 404: errorResponse('Not found') } },
    },
    '/api/admin/import': {
      post: {
        tags: ['Admin - Import and uploads'], summary: 'A11 - Import products from a JSON file', security: session,
        requestBody: { required: true, content: { 'multipart/form-data': { schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } } } },
        responses: { 201: json(ref('ImportSummary'), 'At least one product imported'), 200: json(ref('ImportSummary'), 'No product imported (all entries invalid)'), 400: errorResponse('Not a valid JSON file') },
      },
    },
    '/api/admin/uploads': {
      post: {
        tags: ['Admin - Import and uploads'], summary: 'Upload a product image (PNG, JPEG, WebP, max 2 MB)', security: session,
        requestBody: { required: true, content: { 'multipart/form-data': { schema: { type: 'object', properties: { image: { type: 'string', format: 'binary' } } } } } },
        responses: { 201: json({ type: 'object', properties: { image: { type: 'string', example: '/uploads/1734700000000-a1b2c3.png' } } }, 'Uploaded'), 400: errorResponse('Invalid file') },
      },
    },
  },
};

fs.writeFileSync(path.join(__dirname, '..', 'docs', 'openapi.json'), JSON.stringify(doc, null, 2) + '\n');
console.log('docs/openapi.json written');
