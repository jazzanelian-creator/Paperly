// Registration, login, logout and "who am I" endpoints.
const express = require('express');
const bcrypt = require('bcryptjs');
const { db } = require('../database/db');
const { startSession, endSession } = require('../middleware/auth');
const { cleanText, isValidEmail } = require('../lib/validation');

const router = express.Router();

// Simple in-memory protection against password guessing: max 10 failed logins per IP in 15 minutes.
const failedLogins = new Map();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGINS = 10;

function tooManyAttempts(ip) {
  const entry = failedLogins.get(ip);
  if (!entry) return false;
  if (Date.now() - entry.firstAttempt > LOGIN_WINDOW_MS) {
    failedLogins.delete(ip);
    return false;
  }
  return entry.count >= MAX_FAILED_LOGINS;
}

function recordFailedLogin(ip) {
  const entry = failedLogins.get(ip) || { count: 0, firstAttempt: Date.now() };
  entry.count += 1;
  failedLogins.set(ip, entry);
}

/** Password rules: 8-72 characters (bcrypt uses at most 72 bytes), at least one letter and one digit. */
function isStrongPassword(password) {
  return typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password) <= 72
    && /[A-Za-z]/.test(password) && /\d/.test(password);
}

// POST /api/auth/register - create a CUSTOMER account and log in
router.post('/register', async (req, res) => {
  const fullName = cleanText(req.body.full_name, 3, 100);
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = req.body.password;

  const errors = [];
  if (!fullName) errors.push('Full name must have between 3 and 100 characters.');
  if (!isValidEmail(email)) errors.push('Email address is not valid.');
  if (!isStrongPassword(password)) errors.push('Password must have 8-72 characters and contain at least one letter and one digit.');
  if (errors.length > 0) return res.status(400).json({ error: 'Please correct the form.', details: errors });

  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'An account with this email address already exists.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  // The role is always 'customer' here: any "role" sent by the browser is ignored.
  const result = db.prepare("INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'customer')")
    .run(fullName, email, passwordHash);

  startSession(res, Number(result.lastInsertRowid));
  res.status(201).json({ user: { id: Number(result.lastInsertRowid), full_name: fullName, email, role: 'customer' } });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  if (tooManyAttempts(req.ip)) {
    return res.status(429).json({ error: 'Too many failed login attempts. Please try again in 15 minutes.' });
  }
  const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const passwordMatches = user ? await bcrypt.compare(password, user.password_hash) : false;

  if (!passwordMatches) {
    recordFailedLogin(req.ip);
    // Same message for unknown email and wrong password, so attackers cannot discover valid emails.
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }

  failedLogins.delete(req.ip);
  startSession(res, user.id);
  res.json({ user: { id: user.id, full_name: user.full_name, email: user.email, role: user.role } });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  endSession(req, res);
  res.json({ message: 'Logged out.' });
});

// GET /api/auth/me - current user or null
router.get('/me', (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
