// Server Casa Smart: servește interfața și face legătura cu Tuya Cloud.
// Fără dependențe externe – necesită Node.js 18+.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { TuyaClient } = require('./tuya');
const { MockClient } = require('./mock');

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

const REGIONS = {
  eu: 'https://openapi.tuyaeu.com',
  weu: 'https://openapi-weaz.tuyaeu.com',
  us: 'https://openapi.tuyaus.com',
  cn: 'https://openapi.tuyacn.com',
  in: 'https://openapi.tuyain.com',
};

const PORT = Number(process.env.PORT || 8080);
const APP_PASSWORD = process.env.APP_PASSWORD || '';
const hasTuya = process.env.TUYA_ACCESS_ID && process.env.TUYA_ACCESS_SECRET;
const client = hasTuya
  ? new TuyaClient({
      accessId: process.env.TUYA_ACCESS_ID,
      accessSecret: process.env.TUYA_ACCESS_SECRET,
      endpoint: process.env.TUYA_ENDPOINT || REGIONS[(process.env.TUYA_REGION || 'eu').toLowerCase()] || REGIONS.eu,
      uid: process.env.TUYA_UID,
    })
  : new MockClient();
const MODE = hasTuya ? 'tuya' : 'demo';

// --- utilitare ---
const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json' };

function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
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

function parseSpecItem(f) {
  let values = {};
  try { values = typeof f.values === 'string' ? JSON.parse(f.values || '{}') : (f.values || {}); } catch { /* ignore */ }
  return { code: f.code, name: f.name, type: f.type, values };
}

// --- rute API ---
async function api(req, res, url) {
  if (!authorized(req)) return send(res, 401, { error: 'Parolă necesară' });
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // fără "api"
  const m = req.method;

  if (m === 'GET' && parts[0] === 'info') {
    return send(res, 200, { mode: MODE, scenes: MODE === 'demo' || !!process.env.TUYA_UID, auth: !!APP_PASSWORD });
  }
  if (m === 'GET' && parts[0] === 'devices' && parts.length === 1) {
    return send(res, 200, await client.listDevices());
  }
  if (parts[0] === 'devices' && parts[1]) {
    const id = decodeURIComponent(parts[1]);
    if (m === 'GET' && parts.length === 2) {
      const [spec, status] = await Promise.all([client.getSpec(id), client.getStatus(id)]);
      const functions = (spec.functions || []).map(parseSpecItem);
      const fnCodes = new Set(functions.map((f) => f.code));
      const sensors = (spec.status || []).map(parseSpecItem).filter((s) => !fnCodes.has(s.code));
      return send(res, 200, { id, category: spec.category, functions, sensors, status });
    }
    if (m === 'POST' && parts[2] === 'commands') {
      const body = await readBody(req);
      const commands = Array.isArray(body.commands) ? body.commands : [];
      if (!commands.length || commands.some((c) => typeof c.code !== 'string')) {
        return send(res, 400, { error: 'Comenzi invalide' });
      }
      await client.sendCommands(id, commands.map((c) => ({ code: c.code, value: c.value })));
      return send(res, 200, { ok: true });
    }
  }
  if (m === 'GET' && parts[0] === 'scenes') {
    return send(res, 200, await client.listScenes());
  }
  if (m === 'POST' && parts[0] === 'scenes' && parts[1] && parts[2] && parts[3] === 'trigger') {
    await client.triggerScene(decodeURIComponent(parts[1]), decodeURIComponent(parts[2]));
    return send(res, 200, { ok: true });
  }
  send(res, 404, { error: 'Rută inexistentă' });
}

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) {
      // SPA fallback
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
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    serveStatic(req, res, url);
  } catch (e) {
    console.error(`[${req.method} ${url.pathname}]`, e.message);
    send(res, e.status || 502, { error: e.message });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Casa Smart pornit pe http://localhost:${PORT}  (mod: ${MODE}${APP_PASSWORD ? ', cu parolă' : ''})`);
  if (MODE === 'demo') console.log('Fără chei Tuya în .env – rulez cu dispozitive demo. Vezi README.md.');
});
