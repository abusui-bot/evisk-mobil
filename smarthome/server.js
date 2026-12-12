// Server Casa Smart: servește interfața și face legătura cu Tuya Cloud.
// Fără dependențe externe – necesită Node.js 18+.
// (Aplicația Android nu are nevoie de acest server: vorbește direct cu Tuya Cloud.)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { TuyaClient } = require('./core/tuya');
const { MockClient } = require('./core/mock');
const { handle } = require('./core/router');

// --- încărcare .env (simplu, fără pachete) ---
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

const nodeTransport = {
  sha256: (s) => crypto.createHash('sha256').update(s).digest('hex'),
  hmac: (key, s) => crypto.createHmac('sha256', key).update(s).digest('hex'),
  uuid: () => crypto.randomUUID(),
  async request(method, url, headers, body) {
    const res = await fetch(url, { method, headers, body: body || undefined });
    return { status: res.status, text: await res.text() };
  },
};

const PORT = Number(process.env.PORT || 8080);
const APP_PASSWORD = process.env.APP_PASSWORD || '';
const hasTuya = !!(process.env.TUYA_ACCESS_ID && process.env.TUYA_ACCESS_SECRET);
const ctx = {
  mode: hasTuya ? 'tuya' : 'demo',
  scenes: !hasTuya || !!process.env.TUYA_UID,
  auth: !!APP_PASSWORD,
  client: hasTuya
    ? new TuyaClient({
        accessId: process.env.TUYA_ACCESS_ID,
        accessSecret: process.env.TUYA_ACCESS_SECRET,
        endpoint: process.env.TUYA_ENDPOINT,
        region: process.env.TUYA_REGION,
        uid: process.env.TUYA_UID,
      }, nodeTransport)
    : new MockClient(),
};

// --- utilitare ---
const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json' };

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e5) { reject(new Error('Cerere prea mare')); req.destroy(); } });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(Object.assign(new Error('JSON invalid'), { status: 400 })); } });
  });
}

function authorized(req) {
  if (!APP_PASSWORD) return true;
  const got = Buffer.from(String(req.headers['x-app-key'] || ''));
  const want = Buffer.from(APP_PASSWORD);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) {
      return fs.readFile(path.join(PUBLIC, 'index.html'), (e2, html) => {
        res.writeHead(e2 ? 404 : 200, { 'Content-Type': MIME['.html'] });
        res.end(html || 'Not found');
      });
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      if (!authorized(req)) return send(res, 401, { error: 'Parolă necesară' });
      const body = req.method === 'POST' ? await readBody(req) : null;
      const r = await handle(ctx, req.method, url.pathname, body);
      if (r.status >= 500) console.error(`[${req.method} ${url.pathname}]`, r.data.error);
      return send(res, r.status, r.data);
    }
    serveStatic(req, res, url);
  } catch (e) {
    console.error(`[${req.method} ${url.pathname}]`, e.message);
    send(res, e.status || 500, { error: e.message });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Casa Smart pornit pe http://localhost:${PORT}  (mod: ${ctx.mode}${APP_PASSWORD ? ', cu parolă' : ''})`);
  if (ctx.mode === 'demo') console.log('Fără chei Tuya în .env – rulez cu dispozitive demo. Vezi README.md.');
});
