// Session-based authentication and role-based authorization.
//
// How it works:
//  1. On login we create a long random token (crypto.randomBytes) and send it to the browser
//     in an HttpOnly cookie (JavaScript in the page cannot read it, which protects it from XSS).
//  2. The database stores only the SHA-256 hash of the token, together with the user id and an expiry date.
//  3. On every request, loadUser() reads the cookie, hashes it, looks up the session and sets req.user.
//  4. requireAuth / requireAdmin stop the request if the user is not logged in / not an administrator.
const crypto = require('node:crypto');
const path = require('node:path');
const { db } = require('../database/db');
const config = require('../config');

const SESSION_COOKIE = 'paperly_session';

/** Reads the cookies from the "Cookie" request header into an object. */
function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    try {
      cookies[name] = decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      // ignore malformed cookie values
    }
  }
  return cookies;
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function cookieOptions() {
  return {
    httpOnly: true,                  // not readable from JavaScript
    sameSite: 'lax',                 // not sent with cross-site POST requests (CSRF protection)
    secure: config.isProduction,     // only sent over HTTPS in production
    path: '/',
  };
}

/** Creates a session for the user and sets the session cookie. */
function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const maxAgeMs = config.sessionDays * 24 * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + maxAgeMs).toISOString().slice(0, 19).replace('T', ' ');
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(hashToken(token), userId, expiresAt);
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: maxAgeMs });
}

/** Deletes the current session from the database and the browser. */
function endSession(req, res) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  res.clearCookie(SESSION_COOKIE, cookieOptions());
}

/** Middleware: sets req.user to { id, full_name, email, role } or null. Runs for every request. */
function loadUser(req, res, next) {
  req.user = null;
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token) {
    const user = db.prepare(
      `SELECT u.id, u.full_name, u.email, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > datetime('now')`
    ).get(hashToken(token));
    req.user = user || null;
  }
  next();
}

/** Middleware for API routes that need a logged-in user (any role). */
function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'You must be logged in.' });
  next();
}

/** Middleware for API routes that only administrators may use. */
function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'You must be logged in.' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Administrator access required.' });
  next();
}

/** Middleware for the admin HTML page: redirects instead of returning JSON. */
function requireAdminPage(req, res, next) {
  if (!req.user) return res.redirect('/login.html?next=/admin');
  if (req.user.role !== 'admin') return res.status(403).sendFile(path.join(__dirname, '..', 'public', '403.html'));
  next();
}

/** Removes expired sessions (called periodically from server.js). */
function deleteExpiredSessions() {
  db.prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')").run();
}

module.exports = { loadUser, requireAuth, requireAdmin, requireAdminPage, startSession, endSession, deleteExpiredSessions, parseCookies };
