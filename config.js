// Central configuration. Values come from environment variables (.env file locally).
const path = require('node:path');

// Load variables from a ".env" file if one exists (built into Node.js, no extra package needed).
try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch {
  // No .env file: environment variables from the hosting platform are used instead.
}

const config = {
  port: Number(process.env.PORT) || 3000,
  isProduction: process.env.NODE_ENV === 'production',
  dataDir: path.resolve(__dirname, process.env.DATA_DIR || 'data'),
  sessionDays: Number(process.env.SESSION_DAYS) || 7,
  adminEmail: process.env.ADMIN_EMAIL || 'admin@paperly.test',
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin123!',
  customerEmail: process.env.CUSTOMER_EMAIL || 'customer@paperly.test',
  customerPassword: process.env.CUSTOMER_PASSWORD || 'Customer123!',
};

module.exports = config;
