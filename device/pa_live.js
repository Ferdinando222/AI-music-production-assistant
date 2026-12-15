// Ponte nativo con Live per il mixer, caricato da [v8 pa_live.js] dentro il dispositivo.
// Legge e regola volume, pan, mandate e mute con la Live API di Max (lo script AbletonMCP
// non lo fa). Riceve "req <id> <comando> <json>" e risponde "live_result <id> <json>".

autowatch = 0;
inlets = 1;
outlets = 1;

function atoms(x) {
  return Array.isArray(x) ? x : [x];
}

function str(x) {
  return atoms(x).join(' ');
}

function num(x) {
  return Number(atoms(x)[0]);
}

function obj(path) {
  const a = new LiveAPI(path);
  if (!a || Number(a.id) === 0) throw new Error('Live object not found: ' + path);
  return a;
}

function targetPath(t) {
  if (!t || t.kind === 'track') return 'live_set tracks ' + Number(t ? t.index : 0);
  if (t.kind === 'return') return 'live_set return_tracks ' + Number(t.index);
  if (t.kind === 'master') return 'live_set master_track';
  throw new Error('Destinazione sconosciuta');
}

function paramInfo(path) {
  const p = obj(path);
  const value = num(p.get('value'));
  return { value: value, text: str(p.call('str_for_value', value)), min: num(p.get('min')), max: num(p.get('max')) };
}

// "-6.0 dB" -> -6, "-inf dB" -> -Infinity
function parseDb(text) {
  const t = String(text).toLowerCase();
  if (t.indexOf('inf') >= 0) return t.indexOf('-') >= 0 ? -Infinity : Infinity;
  const m = t.match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : NaN;
}

// Il fader non e' lineare: cerco il valore che Live mostra come "db" dB.
// Trovo l'intervallo di valori mostrati esattamente come quel numero e prendo il centro,
// cosi' il display non finisce sul decimo vicino per arrotondamento.
function valueForDb(p, db) {
  const min = num(p.get('min'));
  const max = num(p.get('max'));
  const shown = (v) => parseDb(str(p.call('str_for_value', v)));
  // Primo valore per cui test(dB mostrato) e' vero (il dB mostrato cresce col valore).
  const edge = (test) => {
    let lo = min;
    let hi = max;
    for (let k = 0; k < 48; k++) {
      const mid = (lo + hi) / 2;
      if (test(shown(mid))) hi = mid;
      else lo = mid;
    }
    return hi;
  };
  const from = edge((d) => d >= db);
  const to = edge((d) => d > db);
  return to > from && shown((from + to) / 2) === db ? (from + to) / 2 : from;
}

function strip(path, withMute, returnNames) {
  const t = obj(path);
  const out = {
    name: str(t.get('name')),
    volume: paramInfo(path + ' mixer_device volume'),
    pan: paramInfo(path + ' mixer_device panning'),
    sends: [],
  };
  if (withMute) {
    out.mute = num(t.get('mute')) === 1;
    out.solo = num(t.get('solo')) === 1;
  }
  const nSends = obj(path + ' mixer_device').getcount('sends');
  for (let s = 0; s < nSends; s++) {
    const p = paramInfo(path + ' mixer_device sends ' + s);
    p.to = returnNames[s] || 'Return ' + s;
    out.sends.push(p);
  }
  return out;
}

const handlers = {
  mixer: function () {
    const set = obj('live_set');
    const nTracks = set.getcount('tracks');
    const nReturns = set.getcount('return_tracks');
    const returnNames = [];
    for (let r = 0; r < nReturns; r++) returnNames.push(str(obj('live_set return_tracks ' + r).get('name')));
    const tracks = [];
    for (let i = 0; i < nTracks; i++) tracks.push(strip('live_set tracks ' + i, true, returnNames));
    const returns = [];
    for (let r = 0; r < nReturns; r++) returns.push(strip('live_set return_tracks ' + r, true, returnNames));
    return { tracks: tracks, returns: returns, master: strip('live_set master_track', false, returnNames) };
  },

  set_volume: function (a) {
    const path = targetPath(a.target) + ' mixer_device volume';
    const p = obj(path);
    return change(path, function () { p.set('value', valueForDb(p, Number(a.db))); });
  },

  set_send: function (a) {
    const path = targetPath(a.target) + ' mixer_device sends ' + Number(a.send);
    const p = obj(path);
    return change(path, function () { p.set('value', valueForDb(p, Number(a.db))); });
  },

  set_pan: function (a) {
    const path = targetPath(a.target) + ' mixer_device panning';
    const p = obj(path);
    return change(path, function () { p.set('value', Math.max(-1, Math.min(1, Number(a.pan) / 50))); });
  },

  set_mute: function (a) {
    const t = obj(targetPath(a.target));
    const before = num(t.get('mute')) === 1;
    t.set('mute', a.mute ? 1 : 0);
    const after = num(t.get('mute')) === 1;
    return { before: before ? 'muta' : 'attiva', after: after ? 'muta' : 'attiva', before_value: before, after_value: after };
  },

  // Parametro di un dispositivo impostato a partire dal valore mostrato da Live:
  // "800 Hz", "1.2 kHz", "120 ms", "0.5 s", "35 %", "-6 dB", oppure una voce come "Highpass".
  set_param_display: function (a) {
    const dpath = targetPath(a.target) + ' devices ' + Number(a.device);
    const index = findParam(dpath, a.parameter);
    const path = dpath + ' parameters ' + index;
    const p = obj(path);
    const r = change(path, function () { p.set('value', valueForDisplay(p, String(a.display))); });
    r.index = index;
    r.name = str(p.get('name'));
    r.clamped = valueForDisplay.clamped || '';
    return r;
  },

  // Rimette un valore grezzo salvato prima (confronto Prima/Dopo).
  set_raw: function (a) {
    if (a.kind === 'mute') {
      obj(targetPath(a.target)).set('mute', a.value ? 1 : 0);
      return { ok: true };
    }
    let path = targetPath(a.target);
    if (a.kind === 'volume') path += ' mixer_device volume';
    else if (a.kind === 'panning') path += ' mixer_device panning';
    else if (a.kind === 'send') path += ' mixer_device sends ' + Number(a.send);
    else if (a.kind === 'param') path += ' devices ' + Number(a.device) + ' parameters ' + Number(a.parameter);
    else throw new Error('Tipo di valore sconosciuto: ' + a.kind);
    obj(path).set('value', Number(a.value));
    return { after: paramInfo(path).text };
  },
};

// Esegue una modifica e restituisce testo e valore grezzo prima e dopo.
function change(path, doIt) {
  const before = paramInfo(path);
  doIt();
  const after = paramInfo(path);
  return { before: before.text, after: after.text, before_value: before.value, after_value: after.value };
}

function findParam(devicePath, parameter) {
  if (typeof parameter === 'number' || /^\d+$/.test(String(parameter))) return Number(parameter);
  const want = String(parameter).trim().toLowerCase();
  const n = obj(devicePath).getcount('parameters');
  for (let i = 0; i < n; i++) {
    if (str(obj(devicePath + ' parameters ' + i).get('name')).toLowerCase() === want) return i;
  }
  throw new Error('The device does not have the parameter "' + parameter + '"');
}

// "1.2 kHz" -> { v: 1200, unit: 'hz' }; "0.5 s" -> { v: 500, unit: 'ms' }
function parseDisplay(text) {
  const t = String(text).trim().toLowerCase().replace(',', '.');
  const m = t.match(/(-?\s*inf|-?\d+(?:\.\d+)?)\s*(khz|hz|ms|s|db|%|st|ct)?/);
  if (!m) return null;
  let v = /inf/.test(m[1]) ? (m[1].indexOf('-') >= 0 ? -Infinity : Infinity) : Number(m[1]);
  let unit = m[2] || '';
  if (unit === 'khz') { v *= 1000; unit = 'hz'; }
  if (unit === 's') { v *= 1000; unit = 'ms'; }
  return { v: v, unit: unit };
}

function valueForDisplay(p, display) {
  valueForDisplay.clamped = '';
  const min = num(p.get('min'));
  const max = num(p.get('max'));
  const shownText = function (v) { return str(p.call('str_for_value', v)); };

  // Parametri a scelte (tipo di filtro, forma d'onda, On/Off): cerco la voce con quel nome.
  if (num(p.get('is_quantized')) === 1) {
    const want = display.trim().toLowerCase();
    for (let v = Math.round(min); v <= Math.round(max); v++) {
      if (shownText(v).trim().toLowerCase() === want) return v;
    }
    const options = [];
    for (let v = Math.round(min); v <= Math.round(max) && options.length < 40; v++) options.push(shownText(v));
    throw new Error('"' + display + '" is not one of the choices: ' + options.join(', '));
  }

  const target = parseDisplay(display);
  if (!target || Number.isNaN(target.v)) throw new Error('Unreadable value: "' + display + '"');
  const lo = parseDisplay(shownText(min));
  const hi = parseDisplay(shownText(max));
  if (!lo || !hi) throw new Error('This parameter does not display a numeric value');
  if (target.unit && lo.unit && target.unit !== lo.unit) {
    throw new Error('Unita\' diversa: il parametro si misura come "' + shownText(min) + '"');
  }
  // Fuori dal campo del parametro: si ferma all'estremo.
  const sign = hi.v >= lo.v ? 1 : -1;
  const t = sign * target.v;
  if (t <= sign * lo.v) { valueForDisplay.clamped = 'minimo'; return min; }
  if (t >= sign * hi.v) { valueForDisplay.clamped = 'massimo'; return max; }
  const shown = function (v) { const d = parseDisplay(shownText(v)); return d ? sign * d.v : NaN; };
  const edge = function (test) {
    let a = min;
    let b = max;
    for (let k = 0; k < 48; k++) {
      const mid = (a + b) / 2;
      if (test(shown(mid))) b = mid;
      else a = mid;
    }
    return b;
  };
  const from = edge(function (d) { return d >= t; });
  const to = edge(function (d) { return d > t; });
  return to > from && shown((from + to) / 2) === t ? (from + to) / 2 : from;
}

function req(id, cmd) {
  // Il JSON arriva come un solo simbolo; se Max lo spezzasse, lo ricompongo.
  const json = Array.prototype.slice.call(arguments, 2).join(' ');
  let reply;
  try {
    const fn = handlers[cmd];
    if (!fn) throw new Error('Comando sconosciuto: ' + cmd);
    reply = { result: fn(json ? JSON.parse(json) : {}) };
  } catch (e) {
    reply = { error: String((e && e.message) || e) };
  }
  outlet(0, 'live_result', id, JSON.stringify(reply));
}
