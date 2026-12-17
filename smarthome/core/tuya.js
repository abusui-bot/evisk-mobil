// Client minimal pentru Tuya Cloud OpenAPI (acoperă dispozitivele Tuya și Smart Life).
// Semnătura HMAC-SHA256 conform https://developer.tuya.com/en/docs/iot/new-singnature
// Universal: rulează în Node (server.js) și în aplicația Android (WebView + punte Java).
// `transport` furnizează: sha256(str) -> hex, hmac(key, str) -> hex, uuid(),
//                         request(method, url, headers, body) -> Promise<{ status, text }>
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else Object.assign(root, m);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const REGIONS = {
    eu: 'https://openapi.tuyaeu.com',
    weu: 'https://openapi-weaz.tuyaeu.com',
    us: 'https://openapi.tuyaus.com',
    cn: 'https://openapi.tuyacn.com',
    in: 'https://openapi.tuyain.com',
  };

  class TuyaClient {
    constructor({ accessId, accessSecret, endpoint, region, uid }, transport) {
      this.accessId = accessId;
      this.secret = accessSecret;
      this.endpoint = (endpoint || REGIONS[(region || 'eu').toLowerCase()] || REGIONS.eu).replace(/\/+$/, '');
      this.uid = uid || null;
      this.tr = transport;
      this.token = null;
      this.tokenExpiresAt = 0;
      this.specCache = new Map();
    }

    async _ensureToken(force = false) {
      if (!force && this.token && Date.now() < this.tokenExpiresAt - 60000) return;
      const r = await this._raw('GET', '/v1.0/token', { grant_type: 1 }, null, false);
      this.token = r.access_token;
      this.tokenExpiresAt = Date.now() + r.expire_time * 1000;
    }

    async _raw(method, path, query, body, withToken = true) {
      const qs = query
        ? Object.keys(query).sort().filter((k) => query[k] !== undefined && query[k] !== '')
            .map((k) => `${k}=${query[k]}`).join('&')
        : '';
      const url = qs ? `${path}?${qs}` : path;
      const bodyStr = body ? JSON.stringify(body) : '';
      const t = Date.now().toString();
      const nonce = this.tr.uuid();
      const token = withToken ? this.token : '';
      const stringToSign = [method, this.tr.sha256(bodyStr), '', url].join('\n');
      const headers = {
        client_id: this.accessId,
        sign: this.tr.hmac(this.secret, this.accessId + token + t + nonce + stringToSign).toUpperCase(),
        sign_method: 'HMAC-SHA256',
        t,
        nonce,
        'Content-Type': 'application/json',
      };
      if (withToken) headers.access_token = token;

      const res = await this.tr.request(method, this.endpoint + url, headers, bodyStr);
      let json;
      try { json = JSON.parse(res.text); } catch (e) { json = { success: false, msg: `HTTP ${res.status}` }; }
      if (!json.success) {
        const err = new Error(`Tuya ${json.code ?? res.status}: ${json.msg || 'eroare necunoscută'}`);
        err.code = json.code;
        throw err;
      }
      return json.result;
    }

    async request(method, path, query, body) {
      await this._ensureToken();
      try {
        return await this._raw(method, path, query, body);
      } catch (e) {
        // 1010 = token invalid, 1011 = token expirat
        if (e.code === 1010 || e.code === 1011) {
          await this._ensureToken(true);
          return this._raw(method, path, query, body);
        }
        throw e;
      }
    }

    async listDevices() {
      let list = [];
      if (this.uid) {
        list = await this.request('GET', `/v1.0/users/${this.uid}/devices`);
      } else {
        // Toate dispozitivele din conturile Smart Life / Tuya legate la proiect
        let lastRowKey;
        for (let i = 0; i < 20; i++) {
          const r = await this.request('GET', '/v1.0/iot-01/associated-users/devices', {
            size: 100,
            last_row_key: lastRowKey,
          });
          list.push(...(r.devices || []));
          if (!r.has_more || !r.last_row_key) break;
          lastRowKey = r.last_row_key;
        }
      }
      const imgBase = this.endpoint.replace('openapi', 'images');
      return list.map((d) => ({
        id: d.id,
        name: d.name,
        category: d.category,
        online: !!d.online,
        product: d.product_name,
        icon: d.icon ? (d.icon.startsWith('http') ? d.icon : `${imgBase}/${d.icon}`) : null,
        status: Object.fromEntries((d.status || []).map((s) => [s.code, s.value])),
      }));
    }

    async getSpec(id) {
      if (this.specCache.has(id)) return this.specCache.get(id);
      const r = await this.request('GET', `/v1.0/iot-03/devices/${id}/specification`);
      this.specCache.set(id, r);
      return r;
    }

    async getStatus(id) {
      const r = await this.request('GET', `/v1.0/iot-03/devices/${id}/status`);
      return Object.fromEntries((r || []).map((s) => [s.code, s.value]));
    }

    async sendCommands(id, commands) {
      return this.request('POST', `/v1.0/iot-03/devices/${id}/commands`, null, { commands });
    }

    async listScenes() {
      if (!this.uid) return [];
      const homes = await this.request('GET', `/v1.0/users/${this.uid}/homes`);
      const out = [];
      for (const h of homes || []) {
        const scenes = await this.request('GET', `/v1.1/homes/${h.home_id}/scenes`).catch(() => []);
        for (const s of scenes || []) {
          out.push({ id: s.scene_id, name: s.name, homeId: String(h.home_id), home: h.name, enabled: s.enabled !== false });
        }
      }
      return out;
    }

    async triggerScene(homeId, sceneId) {
      return this.request('POST', `/v1.0/homes/${homeId}/scenes/${sceneId}/trigger`);
    }
  }

  return { TuyaClient, TUYA_REGIONS: REGIONS };
});
