// Backend local pentru aplicația Android: înlocuiește server.js.
// Folosește core/tuya.js + core/mock.js + core/router.js, iar puntea Java (window.AndroidBridge)
// face cererile HTTPS și semnătura HMAC.
(function () {
  'use strict';
  const B = window.AndroidBridge;
  if (!B) return; // rulează doar în aplicația Android

  const pending = new Map();
  let seq = 0;
  window.__httpCb = function (id, status, text) {
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    clearTimeout(p.timer);
    if (status < 0) p.reject(new Error('Fără conexiune la Tuya Cloud (' + text + ')'));
    else p.resolve({ status, text });
  };

  const transport = {
    sha256: (s) => B.sha256(s),
    hmac: (key, s) => B.hmac(key, s),
    uuid: () => B.uuid(),
    request(method, url, headers, body) {
      return new Promise((resolve, reject) => {
        const id = String(++seq);
        const timer = setTimeout(() => {
          if (pending.delete(id)) reject(new Error('Tuya Cloud nu a răspuns la timp'));
        }, 30000);
        pending.set(id, { resolve, reject, timer });
        B.http(id, method, url, JSON.stringify(headers), body || '');
      });
    },
  };

  const KEY = 'casa-smart-tuya';
  const getConfig = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  let ctx;
  function build() {
    const c = getConfig();
    ctx = c && c.accessId && c.accessSecret
      ? { mode: 'tuya', scenes: !!c.uid, local: true, client: new TuyaClient(c, transport) }
      : { mode: 'demo', scenes: true, local: true, client: new MockClient() };
  }
  build();

  window.LocalBackend = {
    handle: (method, path, body) => handle(ctx, method, path, body),
    getConfig,
    setConfig(c) {
      if (c) localStorage.setItem(KEY, JSON.stringify(c)); else localStorage.removeItem(KEY);
      build();
    },
    async test(c) {
      const list = await new TuyaClient(c, transport).listDevices();
      return list.length;
    },
    version: B.appVersion ? B.appVersion() : '',
  };
})();
