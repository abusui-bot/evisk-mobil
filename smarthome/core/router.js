// Rutele API ale aplicației, comune pentru server.js și aplicația Android.
// handle(ctx, method, path, body) -> Promise<{ status, data }>
// ctx = { client, mode: 'demo'|'tuya', scenes: bool, auth: bool }
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else Object.assign(root, m);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function parseSpecItem(f) {
    let values = {};
    try { values = typeof f.values === 'string' ? JSON.parse(f.values || '{}') : (f.values || {}); } catch (e) { /* ignore */ }
    return { code: f.code, name: f.name, type: f.type, values };
  }

  async function handle(ctx, method, path, body) {
    const { client } = ctx;
    const parts = path.split('?')[0].split('/').filter(Boolean);
    if (parts[0] === 'api') parts.shift();
    const m = method.toUpperCase();
    const ok = (data) => ({ status: 200, data });

    try {
      if (m === 'GET' && parts[0] === 'info') {
        return ok({ mode: ctx.mode, scenes: !!ctx.scenes, auth: !!ctx.auth, local: !!ctx.local });
      }
      if (m === 'GET' && parts[0] === 'devices' && parts.length === 1) {
        return ok(await client.listDevices());
      }
      if (parts[0] === 'devices' && parts[1]) {
        const id = decodeURIComponent(parts[1]);
        if (m === 'GET' && parts.length === 2) {
          const [spec, status] = await Promise.all([client.getSpec(id), client.getStatus(id)]);
          const functions = (spec.functions || []).map(parseSpecItem);
          const fnCodes = new Set(functions.map((f) => f.code));
          const sensors = (spec.status || []).map(parseSpecItem).filter((s) => !fnCodes.has(s.code));
          return ok({ id, category: spec.category, functions, sensors, status });
        }
        if (m === 'POST' && parts[2] === 'commands') {
          const commands = body && Array.isArray(body.commands) ? body.commands : [];
          if (!commands.length || commands.some((c) => !c || typeof c.code !== 'string')) {
            return { status: 400, data: { error: 'Comenzi invalide' } };
          }
          await client.sendCommands(id, commands.map((c) => ({ code: c.code, value: c.value })));
          return ok({ ok: true });
        }
      }
      if (m === 'GET' && parts[0] === 'scenes') {
        return ok(await client.listScenes());
      }
      if (m === 'POST' && parts[0] === 'scenes' && parts[1] && parts[2] && parts[3] === 'trigger') {
        await client.triggerScene(decodeURIComponent(parts[1]), decodeURIComponent(parts[2]));
        return ok({ ok: true });
      }
      return { status: 404, data: { error: 'Rută inexistentă' } };
    } catch (e) {
      return { status: e.status || 502, data: { error: e.message } };
    }
  }

  return { handle };
});
