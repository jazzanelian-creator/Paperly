// Test helper: starts the real Express app on a random port with a fresh temporary database.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function startTestServer() {
  // A new empty data folder: server.js creates the schema and demo data automatically.
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'paperly-test-'));
  const app = require('../server');
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return { baseUrl, close: () => new Promise((resolve) => server.close(resolve)) };
}

/** A tiny HTTP client that remembers the session cookie, like a browser would. */
function createClient(baseUrl) {
  let cookie = '';
  async function request(method, url, body) {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    let payload;
    if (body instanceof FormData) {
      payload = body;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const response = await fetch(baseUrl + url, { method, headers, body: payload, redirect: 'manual' });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) {
      const value = setCookie.split(';')[0];
      cookie = value.endsWith('=') ? '' : value; // cleared cookie = logged out
    }
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: response.status, data, headers: response.headers };
  }
  return {
    get: (url) => request('GET', url),
    post: (url, body) => request('POST', url, body),
    put: (url, body) => request('PUT', url, body),
    patch: (url, body) => request('PATCH', url, body),
    delete: (url) => request('DELETE', url),
    login: (email, password) => request('POST', '/api/auth/login', { email, password }),
  };
}

module.exports = { startTestServer, createClient };
