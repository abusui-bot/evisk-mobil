'use strict';
/* Casa Smart – interfață pentru dispozitive Tuya / Smart Life */

// ---------- Stare ----------
const S = {
  info: null,
  devices: [],
  scenes: null,
  room: 'all',
  sheet: null,          // { id, detail }
  busyUntil: 0,         // nu suprascrie starea optimistă imediat după o comandă
  dragging: false,
};
const LS_KEY = 'casa-smart-config';
const cfg = Object.assign({ names: {}, rooms: [], deviceRoom: {}, favorites: [], hidden: [], showHidden: false },
  JSON.parse(localStorage.getItem(LS_KEY) || '{}'));
const saveCfg = () => localStorage.setItem(LS_KEY, JSON.stringify(cfg));

// ---------- Utilitare ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const devName = (d) => cfg.names[d.id] || d.name || 'Dispozitiv';

async function api(path, opts = {}) {
  if (window.LocalBackend) { // aplicația Android: fără server, direct la Tuya Cloud
    const r = await window.LocalBackend.handle(opts.method || 'GET', path, opts.body ? JSON.parse(opts.body) : null);
    if (r.status >= 400) throw new Error(r.data.error || `Eroare ${r.status}`);
    return r.data;
  }
  const headers = { 'Content-Type': 'application/json' };
  const key = localStorage.getItem('casa-smart-key');
  if (key) headers['x-app-key'] = key;
  const res = await fetch('/api' + path, { ...opts, headers });
  if (res.status === 401) { showLogin(); throw new Error('Parolă necesară'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Eroare ${res.status}`);
  return data;
}

let toastTimer;
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast' + (err ? ' err' : '');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

// ---------- Etichete în română ----------
const LABELS = {
  switch_led: 'Lumină', switch: 'Pornit', switch_1: 'Canal 1', switch_2: 'Canal 2', switch_3: 'Canal 3', switch_4: 'Canal 4',
  bright_value: 'Luminozitate', bright_value_v2: 'Luminozitate', temp_value: 'Temperatură culoare',
  temp_value_v2: 'Temperatură culoare', colour_data: 'Culoare', colour_data_v2: 'Culoare', work_mode: 'Mod',
  countdown_1: 'Oprire automată', countdown: 'Oprire automată', child_lock: 'Blocare copii',
  cur_power: 'Putere', cur_voltage: 'Tensiune', cur_current: 'Curent', add_ele: 'Consum',
  temp_set: 'Temperatură setată', temp_current: 'Temperatură', va_temperature: 'Temperatură',
  va_humidity: 'Umiditate', humidity_value: 'Umiditate', battery_percentage: 'Baterie', battery_state: 'Baterie',
  control: 'Control', percent_control: 'Poziție', percent_state: 'Poziție', mode: 'Mod',
  fan_speed: 'Viteză', fan_speed_enum: 'Viteză', fan_horizontal: 'Oscilare', doorcontact_state: 'Ușă',
  pir: 'Mișcare', pir_state: 'Mișcare', relay_status: 'La revenirea curentului', light_mode: 'Indicator LED',
  eco: 'Eco', window_check: 'Detecție fereastră', frost: 'Antiîngheț',
};
const ENUM_LABELS = {
  white: 'Alb', colour: 'Color', scene: 'Scenă', music: 'Muzică', open: 'Deschide', stop: 'Stop', close: 'Închide',
  auto: 'Auto', manual: 'Manual', eco: 'Eco', cold: 'Răcire', hot: 'Încălzire', wet: 'Dezumidificare', wind: 'Ventilație',
  low: 'Mică', middle: 'Medie', high: 'Mare', on: 'Pornit', off: 'Oprit', memory: 'Ultima stare',
  relay: 'Stare releu', pos: 'Poziție', none: 'Fără', sleep: 'Somn', holiday: 'Vacanță', program: 'Program',
  temp_auto: 'Auto', low_battery: 'Slabă', normal: 'Normală', full: 'Plină',
};
const label = (f) => LABELS[f.code] || f.name || f.code.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const enumLabel = (v) => ENUM_LABELS[v] || String(v).replace(/_/g, ' ');

// ---------- Iconițe ----------
const ICONS = {
  light: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z',
  plug: 'M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4',
  power: 'M12 2v10M18.4 6.6a9 9 0 1 1-12.8 0',
  curtain: 'M3 3h18M6 3v18M18 3v18M6 3c3 5 3 12 0 18M18 3c-3 5-3 12 0 18',
  thermo: 'M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z',
  sensor: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  door: 'M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14 12h.01',
  motion: 'M13 4.5a1.5 1.5 0 1 0 0-.01M9 21l3-6 3 3v3M7 12l3-4 4 1 3 3',
  fan: 'M12 10c0-4 1-7 4-7s2 5-2 7M14 12c4 0 7 1 7 4s-5 2-7-2M12 14c0 4-1 7-4 7s-2-5 2-7M10 12c-4 0-7-1-7-4s5-2 7 2M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2',
  ac: 'M12 2v20M2 12h20M5 5l14 14M19 5L5 19',
  camera: 'M3 7h4l2-3h6l2 3h4v12H3zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  alarm: 'M12 3l9 16H3zM12 10v4M12 17h.01',
  chip: 'M6 6h12v12H6zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4',
  star: 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z',
  close: 'M6 6l12 12M18 6L6 18',
};
const CAT = {
  light: ['dj', 'dd', 'xdd', 'fwd', 'dc', 'tyndj', 'gyd', 'sxd', 'tgq', 'tgkg', 'fsd'],
  plug: ['cz', 'pc', 'wkcz'],
  power: ['kg', 'tdq', 'dlq', 'cjkg', 'qjdcz', 'zndb'],
  curtain: ['cl', 'clkg', 'ckmkzq', 'mc'],
  thermo: ['wk', 'wkf', 'qn', 'rs'],
  sensor: ['wsdcg', 'co2bj', 'pm2.5', 'hjjcy', 'ldcg'],
  door: ['mcs'], motion: ['pir', 'hps'], fan: ['fs', 'fskg'], ac: ['kt', 'ktkzq', 'infrared_ac'],
  camera: ['sp'], lock: ['ms', 'jtmspro', 'videolock'], alarm: ['ywbj', 'rqbj', 'sj', 'cobj', 'sgbj'],
};
const kindOf = (cat) => Object.keys(CAT).find((k) => CAT[k].includes(cat)) || 'chip';
const svg = (name) => `<svg viewBox="0 0 24 24"><path d="${ICONS[name] || ICONS.chip}"/></svg>`;

// ---------- Logică de stare ----------
const PRIMARY = ['switch_led', 'switch', 'switch_1', 'power', 'switch_on'];
function gangs(status) { return Object.keys(status).filter((k) => /^switch_\d+$/.test(k) && typeof status[k] === 'boolean'); }
function primaryCode(status) {
  const g = gangs(status);
  if (g.length > 1 && status.switch_led === undefined) return null; // mai multe canale
  return PRIMARY.find((c) => typeof status[c] === 'boolean') || null;
}
function isOn(d) {
  const s = d.status;
  const p = primaryCode(s);
  if (p) return !!s[p];
  const g = gangs(s);
  if (g.length) return g.some((k) => s[k]);
  if (s.doorcontact_state === true) return true;
  return false;
}
const temp = (v) => (Math.abs(v) > 60 ? v / 10 : v); // euristică pentru scale=1 (fără specificație)
const fmtNum = (n, digits = 1) => Number(n).toLocaleString('ro-RO', { maximumFractionDigits: digits });

function stateText(d) {
  const s = d.status;
  if (!d.online) return 'Offline';
  const parts = [];
  const g = gangs(s);
  if (g.length > 1) parts.push(`${g.filter((k) => s[k]).length}/${g.length} pornite`);
  else {
    const p = primaryCode(s);
    if (p) parts.push(s[p] ? 'Pornit' : 'Oprit');
  }
  const on = isOn(d);
  const bv = s.bright_value_v2 ?? s.bright_value;
  if (on && bv !== undefined && s.work_mode !== 'colour') parts.push(Math.round((bv / (s.bright_value_v2 !== undefined ? 1000 : 255)) * 100) + '%');
  if (s.percent_control !== undefined) parts.push(`Deschis ${s.percent_control}%`);
  if (s.temp_current !== undefined) parts.push(`${fmtNum(temp(s.temp_current))}°C`);
  if (s.temp_set !== undefined && on) parts.push(`setat ${fmtNum(temp(s.temp_set))}°`);
  if (s.va_temperature !== undefined) parts.push(`${fmtNum(temp(s.va_temperature))}°C`);
  const hum = s.va_humidity ?? s.humidity_value;
  if (hum !== undefined) parts.push(`${hum}%`);
  if (s.doorcontact_state !== undefined) parts.push(s.doorcontact_state ? 'Deschisă' : 'Închisă');
  if (s.pir !== undefined) parts.push(s.pir === 'pir' ? 'Mișcare' : 'Liniște');
  if (s.cur_power !== undefined && on) parts.push(`${fmtNum(s.cur_power / 10)} W`);
  return parts.join(' · ') || 'Online';
}

// ---------- Randare listă ----------
function visibleDevices() {
  return S.devices.filter((d) => cfg.showHidden || !cfg.hidden.includes(d.id));
}

function renderRooms() {
  const rooms = ['all', 'fav', ...cfg.rooms];
  if (!rooms.includes(S.room)) S.room = 'all';
  $('#rooms').innerHTML = rooms.map((r) => {
    const name = r === 'all' ? 'Toate' : r === 'fav' ? '★ Favorite' : r;
    return `<button class="chip ${S.room === r ? 'active' : ''}" data-room="${esc(r)}">${esc(name)}</button>`;
  }).join('');
}

function cardHTML(d) {
  const on = isOn(d);
  const kind = kindOf(d.category);
  const p = primaryCode(d.status);
  const g = gangs(d.status);
  const canToggle = d.online && (p || g.length > 1);
  const icon = d.icon && kind === 'chip' ? `<img src="${esc(d.icon)}" alt="">` : svg(kind);
  return `<div class="card ${on ? 'on' : ''} ${d.online ? '' : 'offline'}" data-id="${esc(d.id)}" role="button" tabindex="0">
    <div class="head">
      <div class="dev-icon">${icon}</div>
      ${canToggle ? `<input type="checkbox" class="toggle" data-toggle="${esc(d.id)}" ${on ? 'checked' : ''} aria-label="Pornește/oprește ${esc(devName(d))}">` : ''}
    </div>
    <div>
      <div class="name">${esc(devName(d))}</div>
      <div class="state">${esc(stateText(d))}</div>
    </div>
    ${cfg.favorites.includes(d.id) && S.room !== 'fav' ? '<span class="fav-star">★</span>' : ''}
  </div>`;
}

function renderDevices() {
  renderRooms();
  const box = $('#device-groups');
  const list = visibleDevices();
  if (!S.devices.length) {
    box.innerHTML = S.loaded
      ? `<div class="empty">Nu am găsit dispozitive.<br><span class="small">Verifică dacă ai legat contul Smart Life / Tuya în Tuya IoT Platform.</span></div>`
      : `<div class="grid">${'<div class="skeleton"></div>'.repeat(6)}</div>`;
    return;
  }
  const groups = [];
  if (S.room === 'all') {
    const favs = list.filter((d) => cfg.favorites.includes(d.id));
    if (favs.length) groups.push(['Favorite', favs]);
    const others = list.filter((d) => !cfg.favorites.includes(d.id));
    for (const r of cfg.rooms) {
      const ds = others.filter((d) => cfg.deviceRoom[d.id] === r);
      if (ds.length) groups.push([r, ds]);
    }
    const rest = others.filter((d) => !cfg.rooms.includes(cfg.deviceRoom[d.id]));
    if (rest.length) groups.push([cfg.rooms.length ? 'Fără cameră' : 'Dispozitive', rest]);
  } else if (S.room === 'fav') {
    groups.push(['Favorite', list.filter((d) => cfg.favorites.includes(d.id))]);
  } else {
    groups.push([S.room, list.filter((d) => cfg.deviceRoom[d.id] === S.room)]);
  }
  const html = groups.filter(([, ds]) => ds.length).map(([title, ds]) =>
    `<h2 class="section-title">${esc(title)}</h2><div class="grid">${ds.map(cardHTML).join('')}</div>`).join('');
  box.innerHTML = html || `<div class="empty">Niciun dispozitiv aici.<br><span class="small">${
    S.room === 'fav' ? 'Marchează dispozitive ca favorite din ecranul lor.' : 'Alege camera dispozitivelor din ecranul fiecăruia.'}</span></div>`;
}

function renderSubtitle() {
  const list = S.devices;
  const online = list.filter((d) => d.online).length;
  const on = list.filter((d) => d.online && isOn(d)).length;
  const badge = S.info?.mode === 'demo' ? '<span class="badge demo">DEMO</span>' : '<span class="badge live">Tuya</span>';
  $('#subtitle').innerHTML = `${online}/${list.length} online · ${on} pornite ${badge}`;
}

// ---------- Comenzi ----------
async function sendCommands(id, commands, { quiet = false } = {}) {
  const d = S.devices.find((x) => x.id === id);
  const prev = d ? { ...d.status } : null;
  if (d) Object.assign(d.status, Object.fromEntries(commands.map((c) => [c.code, c.value])));
  if (S.sheet?.id === id && S.sheet.detail) Object.assign(S.sheet.detail.status, Object.fromEntries(commands.map((c) => [c.code, c.value])));
  S.busyUntil = Date.now() + 4000;
  renderDevices(); renderSubtitle();
  try {
    await api(`/devices/${encodeURIComponent(id)}/commands`, { method: 'POST', body: JSON.stringify({ commands }) });
  } catch (e) {
    if (d && prev) d.status = prev;
    if (S.sheet?.id === id && S.sheet.detail && prev) Object.assign(S.sheet.detail.status, prev);
    renderDevices(); renderSubtitle();
    if (S.sheet?.id === id) renderSheet();
    toast(e.message, true);
    return false;
  }
  if (!quiet && S.sheet?.id === id) renderSheet();
  return true;
}

function toggleDevice(id, on) {
  const d = S.devices.find((x) => x.id === id);
  if (!d) return;
  const p = primaryCode(d.status);
  const cmds = p ? [{ code: p, value: on }] : gangs(d.status).map((k) => ({ code: k, value: on }));
  sendCommands(id, cmds);
}

// ---------- Ecran dispozitiv ----------
async function openSheet(id) {
  S.sheet = { id, detail: null };
  $('#sheet-backdrop').hidden = false;
  $('#sheet').hidden = false;
  document.body.style.overflow = 'hidden';
  renderSheet();
  try {
    S.sheet.detail = await api(`/devices/${encodeURIComponent(id)}`);
    if (S.sheet?.id === id) renderSheet();
  } catch (e) {
    if (S.sheet?.id === id) { S.sheet.error = e.message; renderSheet(); }
  }
}
function closeSheet() {
  S.sheet = null;
  $('#sheet-backdrop').hidden = true;
  $('#sheet').hidden = true;
  document.body.style.overflow = '';
}

const scaleOf = (v) => Math.pow(10, v.scale || 0);
function fmtInt(f, raw) {
  const v = f.values || {};
  const n = raw / scaleOf(v);
  const unit = v.unit || '';
  if (f.code.startsWith('countdown')) return raw ? fmtDuration(raw) : 'Oprit';
  if (/^(bright_value|temp_value)/.test(f.code)) {
    return Math.round(((raw - (v.min ?? 0)) / ((v.max ?? 1000) - (v.min ?? 0))) * 100) + '%';
  }
  return `${fmtNum(n, v.scale || 0)}${unit ? (unit === '%' || unit.startsWith('°') ? '' : ' ') + unit : ''}`;
}
function fmtDuration(sec) {
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h ? `${h} h${m ? ' ' + m + ' min' : ''}` : `${m} min`;
}
function parseColour(val) {
  if (typeof val === 'string') { try { val = JSON.parse(val); } catch { val = null; } }
  return val && typeof val === 'object' ? val : { h: 0, s: 1000, v: 1000 };
}
function colourMax(f) {
  const v = f.values || {};
  const def = f.code.endsWith('_v2') ? 1000 : 255;
  return { s: v.s?.max ?? def, v: v.v?.max ?? def };
}
function hsvToCss(h, s, v) { // s,v în 0..1
  const l = v * (1 - s / 2);
  const sl = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l);
  return `hsl(${h} ${Math.round(sl * 100)}% ${Math.round(l * 100)}%)`;
}

function controlHTML(f, status) {
  const val = status[f.code];
  const lab = esc(label(f));
  const code = esc(f.code);
  switch (f.type) {
    case 'Boolean':
      return `<div class="ctl"><label class="switch-row"><span>${lab}</span>
        <input type="checkbox" class="toggle" data-bool="${code}" ${val ? 'checked' : ''}></label></div>`;
    case 'Enum': {
      const range = f.values.range || [];
      if (range.length <= 5) {
        return `<div class="ctl"><div class="ctl-label"><span>${lab}</span></div><div class="seg">${range.map((r) =>
          `<button data-enum="${code}" data-value="${esc(r)}" class="${r === val ? 'active' : ''}">${esc(enumLabel(r))}</button>`).join('')}</div></div>`;
      }
      return `<div class="ctl"><div class="ctl-label"><span>${lab}</span>
        <select data-select="${code}" style="flex:0 1 55%">${range.map((r) =>
          `<option value="${esc(r)}" ${r === val ? 'selected' : ''}>${esc(enumLabel(r))}</option>`).join('')}</select></div></div>`;
    }
    case 'Integer': {
      const v = f.values;
      if (f.code.startsWith('countdown')) {
        const opts = [0, 900, 1800, 3600, 7200].filter((o) => o <= (v.max ?? 86400));
        return `<div class="ctl"><div class="ctl-label"><span>${lab}</span><span class="val">${val ? 'în ' + fmtDuration(val) : 'Oprit'}</span></div>
          <div class="seg">${opts.map((o) => `<button data-enum="${code}" data-num="1" data-value="${o}">${o ? fmtDuration(o) : 'Oprit'}</button>`).join('')}</div></div>`;
      }
      const cls = /^temp_value/.test(f.code) ? 'cct' : '';
      return `<div class="ctl"><div class="ctl-label"><span>${lab}</span><span class="val" data-val="${code}">${esc(fmtInt(f, val ?? v.min ?? 0))}</span></div>
        <input type="range" class="${cls}" data-int="${code}" min="${v.min ?? 0}" max="${v.max ?? 100}" step="${v.step || 1}" value="${val ?? v.min ?? 0}"></div>`;
    }
    case 'Json':
      if (/^colour_data/.test(f.code)) {
        const c = parseColour(val);
        const mx = colourMax(f);
        const presets = [0, 30, 55, 120, 180, 220, 275, 320];
        return `<div class="ctl" data-colour="${code}">
          <div class="ctl-label"><span>${lab}</span><span class="swatch" style="background:${hsvToCss(c.h, c.s / mx.s, 1)}"></span></div>
          <input type="range" class="hue" data-hsv="h" min="0" max="360" value="${c.h}" aria-label="Nuanță">
          <div class="ctl-label small"><span class="muted">Saturație</span></div>
          <input type="range" data-hsv="s" min="0" max="${mx.s}" value="${c.s}" aria-label="Saturație">
          <div class="ctl-label small"><span class="muted">Luminozitate</span><span class="val">${Math.round((c.v / mx.v) * 100)}%</span></div>
          <input type="range" data-hsv="v" min="${Math.round(mx.v / 100)}" max="${mx.v}" value="${c.v}" aria-label="Luminozitate">
          <div class="presets">${presets.map((h) => `<button data-preset="${h}" style="background:hsl(${h} 100% 50%)" aria-label="Nuanță ${h}"></button>`).join('')}</div>
        </div>`;
      }
      return '';
    default:
      return '';
  }
}

function sensorHTML(s, status) {
  const val = status[s.code];
  if (val === undefined || val === null) return '';
  let txt;
  if (s.type === 'Integer') txt = fmtInt(s, val);
  else if (s.type === 'Boolean') txt = s.code === 'doorcontact_state' ? (val ? 'Deschisă' : 'Închisă') : (val ? 'Da' : 'Nu');
  else if (s.type === 'Enum') txt = enumLabel(val);
  else return '';
  return `<div class="sensor"><div class="v">${esc(txt)}</div><div class="l">${esc(label(s))}</div></div>`;
}

function renderSheet() {
  const el = $('#sheet');
  if (!S.sheet) return;
  const d = S.devices.find((x) => x.id === S.sheet.id);
  if (!d) return closeSheet();
  const det = S.sheet.detail;
  const scroll = el.scrollTop;
  const kind = kindOf(d.category);
  const on = isOn(d);
  let body = '';

  if (S.sheet.error) body = `<p class="error">${esc(S.sheet.error)}</p>`;
  else if (!det) body = '<div class="skeleton" style="height:80px"></div><div class="skeleton" style="height:200px;margin-top:12px"></div>';
  else {
    const status = det.status;
    const fns = det.functions.slice();
    const pIdx = fns.findIndex((f) => f.type === 'Boolean' && PRIMARY.includes(f.code));
    const hasMulti = fns.filter((f) => /^switch_\d+$/.test(f.code)).length > 1;
    let power = '';
    if (pIdx >= 0 && !(hasMulti && fns[pIdx].code === 'switch_1')) {
      const pf = fns.splice(pIdx, 1)[0];
      const pon = !!status[pf.code];
      power = `<button class="big-power ${pon ? 'on' : ''}" data-power="${esc(pf.code)}" ${d.online ? '' : 'disabled'}>
        ${svg('power')} ${pon ? 'Pornit' : 'Oprit'}</button>`;
    }
    // la becuri: ascunde controalele care nu țin de modul curent
    const mode = status.work_mode;
    const visible = fns.filter((f) => {
      if (mode === 'colour' && /^(bright_value|temp_value)/.test(f.code)) return false;
      if (mode && mode !== 'colour' && /^colour_data/.test(f.code)) return false;
      if (mode === 'scene' && /^(bright_value|temp_value)/.test(f.code)) return false;
      return true;
    });
    const controls = visible.map((f) => controlHTML(f, status)).join('');
    const sensors = det.sensors.map((s) => sensorHTML(s, status)).join('');
    body = `${power}
      ${sensors ? `<div class="panel"><div class="sensors">${sensors}</div></div>` : ''}
      ${controls ? `<div class="panel ${d.online ? '' : 'offline'}">${controls}</div>` : ''}
      ${!d.online ? '<p class="muted small" style="margin-bottom:12px">Dispozitivul este offline – comenzile nu vor ajunge la el.</p>' : ''}`;
  }

  const roomOpts = ['', ...cfg.rooms].map((r) =>
    `<option value="${esc(r)}" ${(cfg.deviceRoom[d.id] || '') === r ? 'selected' : ''}>${r ? esc(r) : '— fără cameră —'}</option>`).join('');
  el.innerHTML = `<div class="grabber"></div>
    <div class="sheet-head">
      <div class="dev-icon" style="${on ? 'background:var(--accent);color:var(--accent-ink)' : ''}">${svg(kind)}</div>
      <div class="grow"><h2>${esc(devName(d))}</h2><p class="muted small">${esc(d.product || d.category || '')}${d.online ? '' : ' · offline'}</p></div>
      <button class="icon-btn" data-close aria-label="Închide">${svg('close')}</button>
    </div>
    ${body}
    <div class="panel">
      <h3>Personalizare</h3>
      <div class="row" style="margin-top:0"><input type="text" id="rename" value="${esc(devName(d))}" maxlength="40" aria-label="Nume"></div>
      <div class="row"><select id="room-select" aria-label="Cameră">${roomOpts}</select></div>
      <div class="ctl" style="margin-top:6px"><label class="switch-row"><span>Favorit</span>
        <input type="checkbox" class="toggle" id="fav" ${cfg.favorites.includes(d.id) ? 'checked' : ''}></label></div>
      <div class="ctl"><label class="switch-row"><span>Ascunde din listă</span>
        <input type="checkbox" class="toggle" id="hide" ${cfg.hidden.includes(d.id) ? 'checked' : ''}></label></div>
    </div>
    <dl class="kv small"><dt>ID</dt><dd>${esc(d.id)}</dd><dt>Categorie</dt><dd>${esc(d.category)}</dd></dl>`;
  el.scrollTop = scroll;
}

function sheetEvents() {
  const el = $('#sheet');
  const id = () => S.sheet?.id;
  const fnByCode = (code) => S.sheet?.detail?.functions.find((f) => f.code === code);

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-close')) return closeSheet();
    if (t.dataset.power) {
      const cur = !!S.sheet.detail.status[t.dataset.power];
      return sendCommands(id(), [{ code: t.dataset.power, value: !cur }]);
    }
    if (t.dataset.enum) {
      const value = t.dataset.num ? Number(t.dataset.value) : t.dataset.value;
      return sendCommands(id(), [{ code: t.dataset.enum, value }]);
    }
    if (t.dataset.preset !== undefined) {
      const box = t.closest('[data-colour]');
      const f = fnByCode(box.dataset.colour);
      const c = parseColour(S.sheet.detail.status[f.code]);
      const mx = colourMax(f);
      return sendCommands(id(), [{ code: f.code, value: { h: Number(t.dataset.preset), s: mx.s, v: c.v || mx.v } }]);
    }
  });

  el.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.int) {
      const f = fnByCode(t.dataset.int);
      const lab = el.querySelector(`[data-val="${t.dataset.int}"]`);
      if (lab && f) lab.textContent = fmtInt(f, Number(t.value));
    }
    if (t.dataset.hsv) {
      const box = t.closest('[data-colour]');
      const f = fnByCode(box.dataset.colour);
      const mx = colourMax(f);
      const h = +box.querySelector('[data-hsv=h]').value, s = +box.querySelector('[data-hsv=s]').value;
      box.querySelector('.swatch').style.background = hsvToCss(h, s / mx.s, 1);
      if (t.dataset.hsv === 'v') t.previousElementSibling.querySelector('.val').textContent = Math.round((t.value / mx.v) * 100) + '%';
    }
  });

  el.addEventListener('change', (e) => {
    const t = e.target;
    const d = S.devices.find((x) => x.id === id());
    if (t.dataset.bool) return sendCommands(id(), [{ code: t.dataset.bool, value: t.checked }]);
    if (t.dataset.select) return sendCommands(id(), [{ code: t.dataset.select, value: t.value }]);
    if (t.dataset.int) return sendCommands(id(), [{ code: t.dataset.int, value: Number(t.value) }], { quiet: true });
    if (t.dataset.hsv) {
      const box = t.closest('[data-colour]');
      const v = (k) => Number(box.querySelector(`[data-hsv=${k}]`).value);
      return sendCommands(id(), [{ code: box.dataset.colour, value: { h: v('h'), s: v('s'), v: v('v') } }], { quiet: true });
    }
    if (t.id === 'rename') {
      const name = t.value.trim();
      if (name && name !== d.name) cfg.names[d.id] = name; else delete cfg.names[d.id];
      saveCfg(); renderDevices(); renderSheet();
    }
    if (t.id === 'room-select') {
      if (t.value) cfg.deviceRoom[d.id] = t.value; else delete cfg.deviceRoom[d.id];
      saveCfg(); renderDevices();
    }
    if (t.id === 'fav') {
      cfg.favorites = cfg.favorites.filter((x) => x !== d.id);
      if (t.checked) cfg.favorites.push(d.id);
      saveCfg(); renderDevices();
    }
    if (t.id === 'hide') {
      cfg.hidden = cfg.hidden.filter((x) => x !== d.id);
      if (t.checked) cfg.hidden.push(d.id);
      saveCfg(); renderDevices();
    }
  });

  el.addEventListener('pointerdown', (e) => { if (e.target.type === 'range') S.dragging = true; });
  window.addEventListener('pointerup', () => { S.dragging = false; });
}

// ---------- Scene ----------
async function loadScenes() {
  let box = $('#scene-list');
  if (!S.info?.scenes) {
    box.outerHTML = `<div id="scene-list" class="empty">Scenele necesită ${S.info?.local ? '<b>UID</b>-ul contului în Setări' : '<b>TUYA_UID</b> în fișierul .env al serverului'}.<br>
      <span class="small">Îl găsești în Tuya IoT Platform → proiect → Devices → Link App Account (coloana UID).</span></div>`;
    return;
  }
  if (!box.classList.contains('grid')) { box.outerHTML = '<div id="scene-list" class="grid scenes"></div>'; box = $('#scene-list'); }
  try {
    S.scenes = await api('/scenes');
  } catch (e) { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  box.innerHTML = S.scenes.length ? S.scenes.map((s) => `
    <div class="card scene" data-scene="${esc(s.id)}" data-home="${esc(s.homeId)}" role="button" tabindex="0">
      <div class="dev-icon">${svg('star')}</div>
      <div><div class="name" style="margin:0">${esc(s.name)}</div><div class="home">${esc(s.home || '')}</div></div>
    </div>`).join('') : '<div class="empty">Nu există scene Tap-to-Run în contul tău.</div>';
}

// ---------- Setări ----------
function renderSettings() {
  const i = S.info || {};
  $('#settings-info').innerHTML = `<h3>Conexiune</h3>
    <dl class="kv"><dt>Mod</dt><dd>${i.mode === 'demo' ? 'Demo (dispozitive simulate)' : 'Tuya Cloud'}</dd>
    <dt>Dispozitive</dt><dd>${S.devices.length}</dd><dt>Scene</dt><dd>${i.scenes ? 'disponibile' : 'necesită TUYA_UID'}</dd></dl>
    ${i.mode === 'demo' ? `<p class="muted small" style="margin-top:10px">${i.local
      ? 'Completează contul Tuya mai jos ca să vezi dispozitivele tale reale.'
      : 'Pune cheile Tuya în fișierul <b>.env</b> de pe server și repornește-l ca să vezi dispozitivele tale reale. Pașii sunt în README.md.'}</p>` : ''}`;
  renderTuyaPanel();
  $('#room-editor').innerHTML = cfg.rooms.map((r) =>
    `<div class="room-item"><span>${esc(r)} <span class="muted small">(${Object.values(cfg.deviceRoom).filter((x) => x === r).length})</span></span>
     <button data-del-room="${esc(r)}">Șterge</button></div>`).join('') || '<p class="muted small">Nicio cameră încă.</p>';
  $('#show-hidden').checked = cfg.showHidden;
  $('#logout-panel').hidden = !i.auth;
}

// ---------- Cont Tuya (doar în aplicația Android) ----------
function renderTuyaPanel() {
  const box = $('#tuya-panel');
  if (!window.LocalBackend) { box.hidden = true; return; }
  box.hidden = false;
  const c = window.LocalBackend.getConfig() || { region: 'eu' };
  const regions = [['eu', 'Europa Centrală'], ['weu', 'Europa de Vest'], ['us', 'America'], ['cn', 'China'], ['in', 'India']];
  box.innerHTML = `<h3>Cont Tuya / Smart Life</h3>
    <p class="muted small">Cheile proiectului din iot.tuya.com (Cloud → proiectul tău → Overview). Rămân doar pe acest telefon.</p>
    <form id="tuya-form">
      <div class="row"><input id="t-id" placeholder="Access ID / Client ID" value="${esc(c.accessId || '')}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
      <div class="row"><input id="t-secret" type="password" placeholder="Access Secret / Client Secret" value="${esc(c.accessSecret || '')}" autocomplete="off"></div>
      <div class="row"><select id="t-region">${regions.map(([k, n]) => `<option value="${k}" ${c.region === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="row"><input id="t-uid" placeholder="UID cont aplicație (opțional, pentru scene)" value="${esc(c.uid || '')}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
      <div class="row"><button type="button" class="btn" id="t-test">Testează</button><button class="btn primary" style="flex:1">Salvează</button></div>
      ${c.accessId ? '<div class="row"><button type="button" class="btn danger" id="t-clear">Șterge contul (revino la demo)</button></div>' : ''}
      <p id="t-msg" class="muted small" style="margin-top:10px"></p>
    </form>`;
}
function tuyaFormValues() {
  return { accessId: $('#t-id').value.trim(), accessSecret: $('#t-secret').value.trim(),
    region: $('#t-region').value, uid: $('#t-uid').value.trim() };
}
async function applyBackendChange() {
  S.devices = []; S.loaded = false; S.scenes = null;
  S.info = await api('/info');
  renderDevices(); renderSettings();
  await refresh(true);
  renderSettings();
}
function tuyaEvents() {
  const box = $('#tuya-panel');
  const msg = (t, err) => { const m = $('#t-msg'); m.textContent = t; m.className = (err ? 'error' : 'muted') + ' small'; };
  box.addEventListener('click', async (e) => {
    if (e.target.id === 't-test') {
      const c = tuyaFormValues();
      if (!c.accessId || !c.accessSecret) return msg('Completează Access ID și Access Secret.', true);
      msg('Se verifică…');
      try { const n = await window.LocalBackend.test(c); msg(`Conexiune reușită: ${n} dispozitive găsite.`); }
      catch (err) { msg(err.message, true); }
    }
    if (e.target.id === 't-clear') {
      window.LocalBackend.setConfig(null);
      toast('Cont șters – mod demo');
      await applyBackendChange();
    }
  });
  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = tuyaFormValues();
    if (!c.accessId || !c.accessSecret) return msg('Completează Access ID și Access Secret.', true);
    window.LocalBackend.setConfig(c);
    toast('Cont salvat');
    await applyBackendChange();
  });
}

// Butonul „Înapoi” de pe Android: închide întâi ecranele deschise
window.onAndroidBack = function () {
  if (S.sheet) { closeSheet(); return true; }
  const active = document.querySelector('.tabs button.active');
  if (active && active.dataset.view !== 'devices') { document.querySelector('.tabs [data-view="devices"]').click(); return true; }
  return false;
};

// ---------- Autentificare ----------
function showLogin() { $('#login').hidden = false; $('#login-pass').focus(); }

// ---------- Încărcare ----------
async function refresh(manual = false) {
  if (manual) $('#refresh').classList.add('spin');
  try {
    const list = await api('/devices');
    if (Date.now() < S.busyUntil) {
      // păstrează starea optimistă pentru dispozitivele tocmai comandate
      const old = new Map(S.devices.map((d) => [d.id, d.status]));
      list.forEach((d) => { if (old.has(d.id)) d.status = { ...d.status, ...old.get(d.id) }; });
    }
    S.devices = list;
    S.loaded = true;
    renderDevices(); renderSubtitle();
    if (S.sheet?.detail && !S.dragging && Date.now() >= S.busyUntil) {
      const d = list.find((x) => x.id === S.sheet.id);
      if (d) { Object.assign(S.sheet.detail.status, d.status); renderSheet(); }
    }
  } catch (e) {
    if (manual || !S.loaded) toast(e.message, true);
    S.loaded = true;
    if (!S.devices.length) renderDevices();
  } finally {
    $('#refresh').classList.remove('spin');
  }
}

async function init() {
  try { S.info = await api('/info'); } catch (e) { if (!$('#login').hidden) return; toast(e.message, true); }
  $('#login').hidden = true;
  renderDevices();
  await refresh();
  renderSettings();
}

// ---------- Evenimente ----------
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('active', x === b));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + b.dataset.view));
    $('#title').textContent = { devices: 'Casa mea', scenes: 'Scene', settings: 'Setări' }[b.dataset.view];
    if (b.dataset.view === 'scenes') loadScenes();
    if (b.dataset.view === 'settings') renderSettings();
    window.scrollTo(0, 0);
  }));

  $('#rooms').addEventListener('click', (e) => {
    const c = e.target.closest('[data-room]');
    if (c) { S.room = c.dataset.room; renderDevices(); }
  });

  const groups = $('#device-groups');
  groups.addEventListener('click', (e) => {
    if (e.target.matches('[data-toggle]')) return;
    const card = e.target.closest('.card');
    if (card) openSheet(card.dataset.id);
  });
  groups.addEventListener('change', (e) => {
    if (e.target.dataset.toggle) toggleDevice(e.target.dataset.toggle, e.target.checked);
  });
  groups.addEventListener('keydown', (e) => {
    const card = e.target.closest('.card');
    if (card && e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openSheet(card.dataset.id); }
  });

  $('#view-scenes').addEventListener('click', async (e) => {
    const c = e.target.closest('[data-scene]');
    if (!c) return;
    c.classList.add('fired');
    try {
      await api(`/scenes/${encodeURIComponent(c.dataset.home)}/${encodeURIComponent(c.dataset.scene)}/trigger`, { method: 'POST' });
      toast('Scenă rulată: ' + c.querySelector('.name').textContent);
      setTimeout(() => refresh(), 800);
    } catch (err) { toast(err.message, true); }
    setTimeout(() => c.classList.remove('fired'), 900);
  });

  $('#refresh').addEventListener('click', () => refresh(true));
  $('#sheet-backdrop').addEventListener('click', closeSheet);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.sheet) closeSheet(); });
  sheetEvents();
  tuyaEvents();

  $('#add-room').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#new-room').value.trim();
    if (name && !cfg.rooms.includes(name) && name !== 'all' && name !== 'fav') { cfg.rooms.push(name); saveCfg(); }
    $('#new-room').value = '';
    renderSettings(); renderDevices();
  });
  $('#room-editor').addEventListener('click', (e) => {
    const r = e.target.dataset.delRoom;
    if (!r) return;
    cfg.rooms = cfg.rooms.filter((x) => x !== r);
    for (const k of Object.keys(cfg.deviceRoom)) if (cfg.deviceRoom[k] === r) delete cfg.deviceRoom[k];
    saveCfg(); renderSettings(); renderDevices();
  });
  $('#show-hidden').addEventListener('change', (e) => { cfg.showHidden = e.target.checked; saveCfg(); renderDevices(); });
  $('#logout').addEventListener('click', () => { localStorage.removeItem('casa-smart-key'); location.reload(); });

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    localStorage.setItem('casa-smart-key', $('#login-pass').value);
    $('#login-err').textContent = '';
    try { await api('/info'); $('#login').hidden = true; init(); }
    catch { $('#login-err').textContent = 'Parolă greșită'; $('#login').hidden = false; }
  });

  init();
  setInterval(() => { if (document.visibilityState === 'visible' && $('#login').hidden) refresh(); }, 10000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
});
