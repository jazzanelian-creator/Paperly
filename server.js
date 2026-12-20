// Paperly - Express server entry point.
// Starts the web server, serves the static frontend (public/) and the JSON REST API (/api/...).
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const multer = require('multer');

const config = require('./config');
const { db, transaction, isInitialized, createSchema, UPLOADS_DIR } = require('./database/db');
const { seedDatabase } = require('./database/seed');
const { loadUser, requireAdmin, requireAdminPage, deleteExpiredSessions } = require('./middleware/auth');
const HttpError = require('./lib/http-error');
const openApiDocument = require('./docs/openapi.json');

// A fresh installation (e.g. the first start on the hosting platform) gets the tables and demo data automatically.
if (!isInitialized()) {
  createSchema();
  transaction(() => seedDatabase(db));
  console.log('Empty database detected: schema created and demo data inserted.');
}

const app = express();

// On the hosting platform the app runs behind an HTTPS proxy; this lets Express see the real protocol and IP.
if (config.isProduction) app.set('trust proxy', 1);

// Security headers, including a Content Security Policy that only allows scripts from our own domain.
// (Blocks injected inline <script> tags - an extra layer of XSS protection.)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"], // needed by the Swagger UI page
      imgSrc: ["'self'", 'data:'],
      upgradeInsecureRequests: config.isProduction ? [] : null,
    },
  },
}));

app.use(express.json({ limit: '100kb' }));       // parse JSON request bodies
app.use((req, res, next) => {                     // make sure req.body is always an object
  if (req.body === undefined || req.body === null || typeof req.body !== 'object') req.body = {};
  next();
});
app.use(loadUser);                                // sets req.user from the session cookie

// ---------- REST API ----------
app.get('/api/health', (req, res) => res.json({ status: 'ok' })); // used by the hosting platform to check the app is running
app.use('/api/auth', require('./routes/auth'));
app.use('/api', require('./routes/products'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/admin', requireAdmin, require('./routes/admin'));

// API documentation (A3): interactive Swagger UI + raw OpenAPI file
app.get('/api/openapi.json', (req, res) => res.json(openApiDocument));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDocument, { customSiteTitle: 'Paperly API documentation' }));

// Unknown API routes return JSON, not an HTML page
app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found.' }));

// ---------- Pages ----------
// The admin panel page is only sent to administrators (checked on the server).
app.get(['/admin', '/admin.html'], requireAdminPage, (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'admin.html'));
});

app.use('/uploads', express.static(UPLOADS_DIR));                 // images uploaded by administrators
app.use(express.static(path.join(__dirname, 'public')));          // HTML, CSS, JS and images

app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));

// ---------- Error handling ----------
// Any error thrown in a route ends up here and becomes a JSON response with the right status code.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'The file is too large.' : 'File upload failed: ' + err.message;
    return res.status(400).json({ error: message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request body is not valid JSON.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'The request body is too large.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' }); // never send internal details to the browser
});

// Start the server only when this file is run directly (tests import the app without starting it).
if (require.main === module) {
  app.listen(config.port, () => {
    console.log(`Paperly is running at http://localhost:${config.port}`);
  });
  setInterval(deleteExpiredSessions, 60 * 60 * 1000).unref(); // clean old sessions every hour
}

module.exports = app;
