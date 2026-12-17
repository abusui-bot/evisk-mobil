// Mod demo: dispozitive simulate, cu aceeași formă a datelor ca Tuya Cloud.
// Universal: Node și aplicația Android.
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else Object.assign(root, m);
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const int = (code, name, min, max, step = 1, scale = 0, unit = '') => ({
  code, name, type: 'Integer', values: JSON.stringify({ min, max, step, scale, unit }),
});
const bool = (code, name) => ({ code, name, type: 'Boolean', values: '{}' });
const enm = (code, name, range) => ({ code, name, type: 'Enum', values: JSON.stringify({ range }) });
const colour = { code: 'colour_data_v2', name: 'Culoare', type: 'Json',
  values: JSON.stringify({ h: { min: 0, max: 360 }, s: { min: 0, max: 1000 }, v: { min: 0, max: 1000 } }) };

const lightFns = [bool('switch_led', 'Pornit'), enm('work_mode', 'Mod', ['white', 'colour', 'scene']),
  int('bright_value_v2', 'Luminozitate', 10, 1000), int('temp_value_v2', 'Temperatură culoare', 0, 1000), colour];

const devices = [
  { id: 'demo-bec-living', name: 'Bec living', category: 'dj', online: true, product: 'Bec RGB E27',
    functions: lightFns, statusSpec: [],
    status: { switch_led: true, work_mode: 'white', bright_value_v2: 750, temp_value_v2: 400,
      colour_data_v2: { h: 30, s: 800, v: 1000 } } },
  { id: 'demo-banda-led', name: 'Bandă LED bucătărie', category: 'dd', online: true, product: 'Bandă LED RGB',
    functions: lightFns, statusSpec: [],
    status: { switch_led: false, work_mode: 'colour', bright_value_v2: 500, temp_value_v2: 500,
      colour_data_v2: { h: 210, s: 1000, v: 800 } } },
  { id: 'demo-priza-tv', name: 'Priză TV', category: 'cz', online: true, product: 'Priză inteligentă 16A',
    functions: [bool('switch_1', 'Pornit'), int('countdown_1', 'Temporizare', 0, 86400, 1, 0, 's'), bool('child_lock', 'Blocare copii')],
    statusSpec: [int('cur_power', 'Putere', 0, 50000, 1, 1, 'W'), int('cur_voltage', 'Tensiune', 0, 5000, 1, 1, 'V'),
      int('cur_current', 'Curent', 0, 30000, 1, 0, 'mA')],
    status: { switch_1: true, countdown_1: 0, child_lock: false, cur_power: 874, cur_voltage: 2312, cur_current: 412 } },
  { id: 'demo-intrerupator-hol', name: 'Întrerupător hol', category: 'kg', online: true, product: 'Întrerupător 2 canale',
    functions: [bool('switch_1', 'Canal 1'), bool('switch_2', 'Canal 2')], statusSpec: [],
    status: { switch_1: false, switch_2: true } },
  { id: 'demo-jaluzele', name: 'Jaluzele dormitor', category: 'cl', online: true, product: 'Motor jaluzele',
    functions: [enm('control', 'Control', ['open', 'stop', 'close']), int('percent_control', 'Poziție', 0, 100, 1, 0, '%')],
    statusSpec: [], status: { control: 'stop', percent_control: 40 } },
  { id: 'demo-termostat', name: 'Termostat', category: 'wk', online: true, product: 'Termostat centrală',
    functions: [bool('switch', 'Pornit'), int('temp_set', 'Temperatură setată', 50, 350, 5, 1, '°C'),
      enm('mode', 'Mod', ['auto', 'manual', 'eco']), bool('child_lock', 'Blocare copii')],
    statusSpec: [int('temp_current', 'Temperatură curentă', -200, 600, 1, 1, '°C')],
    status: { switch: true, temp_set: 215, mode: 'manual', child_lock: false, temp_current: 207 } },
  { id: 'demo-senzor-baie', name: 'Senzor baie', category: 'wsdcg', online: true, product: 'Senzor temperatură și umiditate',
    functions: [], statusSpec: [int('va_temperature', 'Temperatură', -200, 600, 1, 1, '°C'),
      int('va_humidity', 'Umiditate', 0, 100, 1, 0, '%'), int('battery_percentage', 'Baterie', 0, 100, 1, 0, '%')],
    status: { va_temperature: 236, va_humidity: 64, battery_percentage: 82 } },
  { id: 'demo-usa', name: 'Ușă intrare', category: 'mcs', online: true, product: 'Senzor ușă',
    functions: [], statusSpec: [bool('doorcontact_state', 'Ușă deschisă'), int('battery_percentage', 'Baterie', 0, 100, 1, 0, '%')],
    status: { doorcontact_state: false, battery_percentage: 95 } },
  { id: 'demo-ventilator', name: 'Ventilator birou', category: 'fs', online: false, product: 'Ventilator',
    functions: [bool('switch', 'Pornit'), enm('fan_speed_enum', 'Viteză', ['1', '2', '3']), bool('fan_horizontal', 'Oscilare')],
    statusSpec: [], status: { switch: false, fan_speed_enum: '2', fan_horizontal: false } },
];

const scenes = [
  { id: 'sc-acasa', name: 'Am ajuns acasă', homeId: 'demo', home: 'Casa demo', enabled: true,
    actions: [['demo-bec-living', 'switch_led', true], ['demo-intrerupator-hol', 'switch_1', true]] },
  { id: 'sc-plecat', name: 'Plec de acasă', homeId: 'demo', home: 'Casa demo', enabled: true,
    actions: [['demo-bec-living', 'switch_led', false], ['demo-banda-led', 'switch_led', false],
      ['demo-intrerupator-hol', 'switch_1', false], ['demo-intrerupator-hol', 'switch_2', false],
      ['demo-priza-tv', 'switch_1', false]] },
  { id: 'sc-film', name: 'Seară de film', homeId: 'demo', home: 'Casa demo', enabled: true,
    actions: [['demo-bec-living', 'bright_value_v2', 150], ['demo-banda-led', 'switch_led', true],
      ['demo-jaluzele', 'percent_control', 0], ['demo-priza-tv', 'switch_1', true]] },
];

const find = (id) => {
  const d = devices.find((x) => x.id === id);
  if (!d) throw Object.assign(new Error('Dispozitiv inexistent'), { status: 404 });
  return d;
};

const pub = (d) => ({ id: d.id, name: d.name, category: d.category, online: d.online, product: d.product,
  icon: null, status: { ...d.status } });

class MockClient {
  async listDevices() {
    // Simulează mici variații la senzori
    const s = find('demo-priza-tv').status;
    if (s.switch_1) s.cur_power = 820 + Math.round(Math.random() * 120); else s.cur_power = 0;
    return devices.map(pub);
  }
  async getSpec(id) {
    const d = find(id);
    return { category: d.category, functions: d.functions, status: [...d.functions, ...d.statusSpec] };
  }
  async getStatus(id) { return { ...find(id).status }; }
  async sendCommands(id, commands) {
    const d = find(id);
    if (!d.online) throw Object.assign(new Error('Dispozitivul este offline'), { status: 409 });
    for (const c of commands) {
      d.status[c.code] = c.value;
      if (c.code === 'control' && d.status.percent_control !== undefined) {
        if (c.value === 'open') d.status.percent_control = 100;
        if (c.value === 'close') d.status.percent_control = 0;
      }
      if (c.code === 'switch_1' && d.status.cur_power !== undefined && !c.value) d.status.cur_power = 0;
    }
    return true;
  }
  async listScenes() { return scenes.map(({ actions, ...s }) => s); }
  async triggerScene(homeId, sceneId) {
    const sc = scenes.find((s) => s.id === sceneId);
    if (!sc) throw Object.assign(new Error('Scenă inexistentă'), { status: 404 });
    for (const [id, code, value] of sc.actions) find(id).status[code] = value;
    return true;
  }
}

return { MockClient };
});
