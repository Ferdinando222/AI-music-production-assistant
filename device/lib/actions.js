'use strict';
// Fase 3: modifiche al set. Claude non tocca mai Live direttamente: propone un elenco di azioni,
// l'utente le vede in anteprima e le esegue con Applica. Qui ci sono la verifica delle azioni
// (before preview), English descriptions, and execution through the AbletonMCP script.

const { pitchName, beatsPerBar } = require('./live_context');

const MAX_ACTIONS = 60;
const MAX_NOTES = 2000;
const MAX_BEATS = 4096;

const ACTION_TYPES = [
  'create_midi_track', 'create_audio_track', 'rename_track', 'set_tempo',
  'create_clip', 'add_notes', 'replace_notes', 'rename_clip', 'delete_clip',
  'clip_to_arrangement', 'create_locator', 'load_device', 'set_parameter',
  'set_volume', 'set_pan', 'set_send', 'set_mute',
];

const NOTE_INDEX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// "C3" -> 60 (convenzione di Live), accetta anche numeri MIDI.
function parsePitch(p) {
  if (typeof p === 'number' && Number.isInteger(p)) return p;
  if (typeof p === 'string') {
    const t = p.trim();
    if (/^\d+$/.test(t)) return Number(t);
    const m = t.match(/^([A-Ga-g])([#b]?)(-?\d)$/);
    if (m) {
      let v = NOTE_INDEX[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
      return v + (Number(m[3]) + 2) * 12;
    }
  }
  return NaN;
}

function fail(i, msg) {
  throw new Error(`Action ${i + 1}: ${msg}`);
}

function num(v) {
  return typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
}

function normNotes(i, raw) {
  if (!Array.isArray(raw)) fail(i, 'notes must be an array of notes');
  if (raw.length > MAX_NOTES) fail(i, `too many notes (maximum ${MAX_NOTES})`);
  return raw.map((n, k) => {
    const pitch = parsePitch(n.pitch);
    const start = num(n.start != null ? n.start : n.start_time);
    const duration = num(n.duration);
    const velocity = n.velocity == null ? 100 : Math.round(num(n.velocity));
    if (!(pitch >= 0 && pitch <= 127)) fail(i, `note ${k + 1}: invalid pitch (${n.pitch})`);
    if (!(start >= 0 && start < MAX_BEATS)) fail(i, `note ${k + 1}: invalid start (${n.start})`);
    if (!(duration > 0 && duration <= MAX_BEATS)) fail(i, `note ${k + 1}: invalid duration (${n.duration})`);
    if (!(velocity >= 1 && velocity <= 127)) fail(i, `note ${k + 1}: invalid velocity (${n.velocity})`);
    return { pitch, start_time: start, duration, velocity, mute: false };
  });
}

function noteRange(notes) {
  if (!notes.length) return '';
  const ps = notes.map((n) => n.pitch);
  const lo = Math.min(...ps);
  const hi = Math.max(...ps);
  return lo === hi ? pitchName(lo) : `${pitchName(lo)}–${pitchName(hi)}`;
}

function panLabel(p) {
  if (p === 0) return 'C';
  return p < 0 ? `${Math.abs(p)}L` : `${p}R`;
}

function dbLabel(d) {
  return `${d > 0 ? '+' : ''}${d} dB`;
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

// Modello leggero del set, per simulare la proposta prima di eseguirla e per risolvere
// tracce e slot durante l'esecuzione.
class SetModel {
  constructor(snap) {
    const scenes = (snap.scenes || []).length || 8;
    this.bpb = beatsPerBar(snap.session);
    this.tempo = (snap.session && snap.session.tempo) || 120;
    this.sceneCount = scenes;
    this.returns = (snap.return_tracks || []).map((r) => r.name);
    this.tracks = (snap.tracks || []).map((t) => ({
      name: t.name,
      midi: Boolean(t.is_midi_track),
      slots: (t.clip_slots || []).map((cs) => (cs.has_clip && cs.clip ? cs.clip.name || 'clip' : null)),
      devices: (t.devices || []).map((d) => d.name),
    }));
  }

  // track: indice (numero) o nome; i nomi cercano dall'ultima traccia, cosi' vince quella appena creata.
  trackIndex(i, ref) {
    if (typeof ref === 'number' || (typeof ref === 'string' && /^\d+$/.test(ref))) {
      const n = Number(ref);
      if (!this.tracks[n]) fail(i, `track ${n} does not exist`);
      return n;
    }
    if (typeof ref === 'string' && ref.trim()) {
      const want = ref.trim().toLowerCase();
      for (let k = this.tracks.length - 1; k >= 0; k--) if (this.tracks[k].name.toLowerCase() === want) return k;
      fail(i, `could not find track "${ref}"`);
    }
    fail(i, 'missing track (track)');
    return -1;
  }

  // Destinazione per il mixer: traccia, traccia return (per nome) o "master".
  target(i, ref) {
    if (typeof ref === 'string' && ref.trim().toLowerCase() === 'master') return { kind: 'master', label: 'Master' };
    if (typeof ref === 'string' && !/^\d+$/.test(ref)) {
      const want = ref.trim().toLowerCase();
      const ti = this.tracks.map((t) => t.name.toLowerCase()).lastIndexOf(want);
      if (ti < 0) {
        const ri = this.returns.findIndex((r) => r.toLowerCase() === want);
        if (ri >= 0) return { kind: 'return', index: ri, label: `"${this.returns[ri]}"` };
      }
    }
    const ti = this.trackIndex(i, ref);
    return { kind: 'track', index: ti, label: `"${this.tracks[ti].name}"` };
  }

  sendIndex(i, ref) {
    if (typeof ref === 'number' || /^\d+$/.test(String(ref))) {
      const n = Number(ref);
      if (n >= this.returns.length) fail(i, `send ${n} does not exist`);
      return n;
    }
    const want = String(ref || '').trim().toLowerCase();
    // Accetta il nome della return ("A-Reverb") o la sola lettera ("A").
    const k = this.returns.findIndex((r) => r.toLowerCase() === want || r.toLowerCase().startsWith(`${want}-`));
    if (k < 0) fail(i, `could not find send "${ref}"`);
    return k;
  }

  addTrack(index, name, midi) {
    const t = { name: name || (midi ? 'MIDI' : 'Audio'), midi, slots: new Array(this.sceneCount).fill(null), devices: [] };
    if (index == null || index < 0 || index >= this.tracks.length) {
      this.tracks.push(t);
      return this.tracks.length - 1;
    }
    this.tracks.splice(index, 0, t);
    return index;
  }

  firstFreeSlot(ti) {
    const k = this.tracks[ti].slots.findIndex((s) => s === null);
    return k;
  }
}

// Verifica le azioni sul modello e restituisce azioni normalizzate + righe di anteprima.
function plan(actions, snap) {
  if (!Array.isArray(actions) || !actions.length) throw new Error('The proposal contains no actions');
  if (actions.length > MAX_ACTIONS) throw new Error(`Too many actions in one proposal (maximum ${MAX_ACTIONS})`);
  const m = new SetModel(snap);
  const out = [];

  actions.forEach((a, i) => {
    if (!a || !ACTION_TYPES.includes(a.type)) fail(i, `unknown type "${a && a.type}"`);
    const x = { type: a.type };
    let text = '';
    let danger = false;
    const tname = (ti) => `"${m.tracks[ti].name}"`;
    const clipRef = () => {
      const ti = m.trackIndex(i, a.track);
      const slot = Math.round(num(a.slot));
      if (!(slot >= 0)) fail(i, 'missing clip slot (slot)');
      if (slot >= m.tracks[ti].slots.length) fail(i, `track ${tname(ti)} does not have slot ${slot}`);
      if (!m.tracks[ti].slots[slot]) fail(i, `slot ${slot} of ${tname(ti)} does not contain a clip`);
      x.track = a.track;
      x.slot = slot;
      return { ti, slot, clip: m.tracks[ti].slots[slot] };
    };

    switch (a.type) {
      case 'create_midi_track':
      case 'create_audio_track': {
        const midi = a.type === 'create_midi_track';
        x.name = a.name ? String(a.name).slice(0, 100) : '';
        x.index = a.index == null ? -1 : Math.round(num(a.index));
        if (Number.isNaN(x.index)) fail(i, 'index non valido');
        const at = m.addTrack(x.index, x.name, midi);
        text = `Create ${midi ? 'MIDI' : 'audio'} track${x.name ? ` "${x.name}"` : ''} ${x.index < 0 || at === m.tracks.length - 1 ? 'at the end' : `at position ${at}`}`;
        break;
      }
      case 'rename_track': {
        const ti = m.trackIndex(i, a.track);
        if (!a.name) fail(i, 'missing new name (name)');
        x.track = a.track;
        x.name = String(a.name).slice(0, 100);
        text = `Rename track ${tname(ti)} to "${x.name}"`;
        m.tracks[ti].name = x.name;
        break;
      }
      case 'set_tempo': {
        x.bpm = num(a.bpm);
        if (!(x.bpm >= 20 && x.bpm <= 999)) fail(i, 'invalid tempo (20 to 999 BPM)');
        text = `Set tempo to ${x.bpm} BPM (from ${m.tempo})`;
        m.tempo = x.bpm;
        break;
      }
      case 'create_clip': {
        const ti = m.trackIndex(i, a.track);
        if (!m.tracks[ti].midi) fail(i, `track ${tname(ti)} is audio: MIDI clips must go on a MIDI track`);
        let slot = a.slot == null ? m.firstFreeSlot(ti) : Math.round(num(a.slot));
        if (slot < 0) fail(i, `track ${tname(ti)} has no free slots`);
        if (!(slot >= 0) || slot >= m.tracks[ti].slots.length) fail(i, `track ${tname(ti)} does not have slot ${a.slot}`);
        if (m.tracks[ti].slots[slot]) fail(i, `slot ${slot} of ${tname(ti)} is already occupied by "${m.tracks[ti].slots[slot]}"`);
        const beats = a.length_beats != null ? num(a.length_beats) : num(a.length_bars) * m.bpb;
        if (!(beats > 0 && beats <= MAX_BEATS)) fail(i, 'invalid clip length (length_bars)');
        x.track = a.track;
        x.slot = a.slot == null ? null : slot;
        x.length = beats;
        x.name = a.name ? String(a.name).slice(0, 100) : '';
        x.notes = a.notes ? normNotes(i, a.notes) : [];
        m.tracks[ti].slots[slot] = x.name || 'clip';
        const range = noteRange(x.notes);
        text = `Create clip${x.name ? ` "${x.name}"` : ''} on ${tname(ti)}, slot ${slot}, ${plural(beats / m.bpb, 'bar', 'bars')}, ${plural(x.notes.length, 'note', 'notes')}${range ? ` (${range})` : ''}`;
        break;
      }
      case 'add_notes':
      case 'replace_notes': {
        const { ti, slot, clip } = clipRef();
        x.notes = normNotes(i, a.notes);
        const range = noteRange(x.notes);
        text = a.type === 'add_notes'
          ? `Add ${plural(x.notes.length, 'note', 'notes')}${range ? ` (${range})` : ''} to clip "${clip}" (${tname(ti)}, slot ${slot})`
          : `Replace notes in clip "${clip}" (${tname(ti)}, slot ${slot}) with ${plural(x.notes.length, 'note', 'notes')}${range ? ` (${range})` : ''}`;
        danger = a.type === 'replace_notes';
        break;
      }
      case 'rename_clip': {
        const { ti, slot, clip } = clipRef();
        if (!a.name) fail(i, 'manca il nuovo nome (name)');
        x.name = String(a.name).slice(0, 100);
        text = `Rename clip "${clip}" (${tname(ti)}, slot ${slot}) to "${x.name}"`;
        m.tracks[ti].slots[slot] = x.name;
        break;
      }
      case 'delete_clip': {
        const { ti, slot, clip } = clipRef();
        text = `Delete clip "${clip}" (${tname(ti)}, slot ${slot})`;
        danger = true;
        m.tracks[ti].slots[slot] = null;
        break;
      }
      case 'clip_to_arrangement': {
        const { ti, slot, clip } = clipRef();
        x.bar = num(a.bar);
        if (!(x.bar >= 1 && x.bar <= 10000)) fail(i, 'battuta non valida (bar, da 1)');
        text = `Copy clip "${clip}" from ${tname(ti)} to Arrangement at bar ${x.bar}`;
        break;
      }
      case 'create_locator': {
        x.bar = num(a.bar);
        if (!(x.bar >= 1 && x.bar <= 10000)) fail(i, 'battuta non valida (bar, da 1)');
        x.name = a.name ? String(a.name).slice(0, 100) : '';
        text = `Create locator${x.name ? ` "${x.name}"` : ''} at bar ${x.bar}`;
        break;
      }
      case 'load_device': {
        const ti = m.trackIndex(i, a.track);
        if (!a.path && !a.uri) fail(i, 'indica il dispositivo con path (es. "instruments/Wavetable") o uri');
        x.track = a.track;
        x.path = a.path ? String(a.path) : '';
        x.uri = a.uri ? String(a.uri) : '';
        const label = x.path ? x.path.split('/').filter(Boolean).pop() : x.uri;
        text = `Load ${label} onto ${tname(ti)}`;
        m.tracks[ti].devices.push(label);
        break;
      }
      case 'set_parameter': {
        const ti = m.trackIndex(i, a.track);
        const d = Math.round(num(a.device));
        if (!(d >= 0)) fail(i, 'manca il dispositivo (device, indice da 0)');
        if (d >= m.tracks[ti].devices.length) fail(i, `${tname(ti)} does not have device ${d}`);
        if (a.parameter == null || a.parameter === '') fail(i, 'missing parameter (parameter, index or name)');
        x.track = a.track;
        x.device = d;
        x.parameter = a.parameter;
        if (a.display != null && String(a.display).trim() !== '') {
          x.display = String(a.display).trim().slice(0, 40);
        } else {
          x.value = num(a.value);
          if (Number.isNaN(x.value)) fail(i, 'provide a value: display with units (e.g. "800 Hz") or value');
        }
        text = `Set ${typeof a.parameter === 'number' ? `parameter ${a.parameter}` : `"${a.parameter}"`} of ${m.tracks[ti].devices[d]} on ${tname(ti)} to ${x.display != null ? x.display : x.value}`;
        break;
      }
      case 'set_volume': {
        const t = m.target(i, a.track);
        x.target = { kind: t.kind, index: t.index };
        x.track = a.track;
        x.db = num(a.db);
        if (!(x.db >= -70 && x.db <= 6)) fail(i, 'volume non valido (db, da -70 a +6)');
        text = `Set volume for ${t.label} to ${dbLabel(x.db)}`;
        break;
      }
      case 'set_pan': {
        const t = m.target(i, a.track);
        x.target = { kind: t.kind, index: t.index };
        x.track = a.track;
        x.pan = Math.round(num(a.pan));
        if (!(x.pan >= -50 && x.pan <= 50)) fail(i, 'pan non valido (da -50 = tutto a sinistra a 50 = tutto a destra)');
        text = `Set pan for ${t.label} to ${panLabel(x.pan)}`;
        break;
      }
      case 'set_send': {
        const t = m.target(i, a.track);
        if (t.kind === 'master') fail(i, 'the Master has no sends');
        x.target = { kind: t.kind, index: t.index };
        x.track = a.track;
        x.send = m.sendIndex(i, a.send);
        x.db = num(a.db);
        if (!(x.db >= -70 && x.db <= 0)) fail(i, 'invalid send level (db, from -70 to 0)');
        text = `Set send to "${m.returns[x.send]}" for ${t.label} to ${dbLabel(x.db)}`;
        break;
      }
      case 'set_mute': {
        const t = m.target(i, a.track);
        if (t.kind === 'master') fail(i, 'the Master cannot be muted');
        x.target = { kind: t.kind, index: t.index };
        x.track = a.track;
        x.mute = a.mute !== false;
        text = x.mute ? `Mute ${t.label}` : `Unmute ${t.label}`;
        break;
      }
      default:
        break;
    }
    out.push({ action: x, text, danger });
  });
  return out;
}

// Esegue le azioni in ordine. Si ferma al primo errore: le successive restano non eseguite.
async function execute(items, bridge, maxLive) {
  const snap = await bridge.command('get_session_snapshot', { include_notes: false, include_params: false });
  const m = new SetModel(snap);
  const results = [];
  let stopped = false;

  for (let i = 0; i < items.length; i++) {
    const a = items[i].action;
    if (stopped) {
      results.push({ ok: false, skipped: true, error: 'Non eseguita: un\'azione precedente non e\' riuscita' });
      continue;
    }
    try {
      let detail = '';
      let restore = null; // valori grezzi prima e dopo, per il confronto Prima/Dopo
      switch (a.type) {
        case 'create_midi_track':
        case 'create_audio_track': {
          const r = await bridge.command(a.type, { index: a.index });
          const at = m.addTrack(a.index, a.name, a.type === 'create_midi_track');
          const idx = r && typeof r.index === 'number' ? r.index : at;
          if (a.name) await bridge.command('set_track_name', { track_index: idx, name: a.name });
          m.tracks[idx].name = a.name || (r && r.name) || m.tracks[idx].name;
          detail = `traccia ${idx}`;
          break;
        }
        case 'rename_track': {
          const ti = m.trackIndex(i, a.track);
          await bridge.command('set_track_name', { track_index: ti, name: a.name });
          m.tracks[ti].name = a.name;
          break;
        }
        case 'set_tempo':
          await bridge.command('set_tempo', { tempo: a.bpm });
          break;
        case 'create_clip': {
          const ti = m.trackIndex(i, a.track);
          const slot = a.slot == null ? m.firstFreeSlot(ti) : a.slot;
          if (slot < 0) throw new Error('nessuno slot libero');
          await bridge.command('create_clip', { track_index: ti, clip_index: slot, length: a.length });
          m.tracks[ti].slots[slot] = a.name || 'clip';
          if (a.name) await bridge.command('set_clip_name', { track_index: ti, clip_index: slot, name: a.name });
          if (a.notes.length) await bridge.command('add_notes_to_clip', { track_index: ti, clip_index: slot, notes: a.notes });
          detail = `slot ${slot}`;
          break;
        }
        case 'add_notes':
        case 'replace_notes': {
          const ti = m.trackIndex(i, a.track);
          if (a.type === 'replace_notes') await bridge.command('clear_notes_from_clip', { track_index: ti, clip_index: a.slot });
          if (a.notes.length) await bridge.command('add_notes_to_clip', { track_index: ti, clip_index: a.slot, notes: a.notes });
          break;
        }
        case 'rename_clip': {
          const ti = m.trackIndex(i, a.track);
          await bridge.command('set_clip_name', { track_index: ti, clip_index: a.slot, name: a.name });
          m.tracks[ti].slots[a.slot] = a.name;
          break;
        }
        case 'delete_clip': {
          const ti = m.trackIndex(i, a.track);
          await bridge.command('delete_clip', { track_index: ti, clip_index: a.slot });
          m.tracks[ti].slots[a.slot] = null;
          break;
        }
        case 'clip_to_arrangement': {
          const ti = m.trackIndex(i, a.track);
          await bridge.command('duplicate_session_clip_to_arrangement', {
            track_index: ti, clip_index: a.slot, destination_time: (a.bar - 1) * m.bpb,
          });
          break;
        }
        case 'create_locator':
          await bridge.command('create_locator', { name: a.name, time: (a.bar - 1) * m.bpb });
          break;
        case 'load_device': {
          const ti = m.trackIndex(i, a.track);
          let uri = a.uri;
          let label = uri;
          if (!uri) {
            const parts = a.path.split('/').filter(Boolean);
            const name = parts.pop();
            const listing = await bridge.command('get_browser_items_at_path', { path: parts.join('/') });
            if (listing && listing.error) throw new Error(listing.error);
            const items = (listing && listing.items) || [];
            const hit = items.find((it) => it.name.toLowerCase() === name.toLowerCase() && it.is_loadable)
              || items.find((it) => it.name.toLowerCase().replace(/\.\w+$/, '') === name.toLowerCase() && it.is_loadable);
            if (!hit || !hit.uri) throw new Error(`non trovo "${name}" in ${parts.join('/') || 'browser'}`);
            uri = hit.uri;
            label = hit.name;
          }
          await bridge.command('load_instrument_or_effect', { track_index: ti, uri });
          m.tracks[ti].devices.push(label);
          break;
        }
        case 'set_parameter': {
          const ti = m.trackIndex(i, a.track);
          const trackName = m.tracks[ti].name;
          if (a.display != null) {
            if (!maxLive || !maxLive.available) throw new Error('i valori con l\'unita\' si impostano solo con il dispositivo caricato in Live');
            const r = await maxLive.request('set_param_display', {
              target: { kind: 'track', index: ti }, device: a.device, parameter: a.parameter, display: a.display,
            });
            detail = `ora ${r.after} (prima ${r.before})${r.clamped ? `, fermato al ${r.clamped} del parametro` : ''}`;
            restore = { kind: 'param', trackName, target: { kind: 'track', index: ti }, device: a.device, parameter: r.index, before: r.before_value, after: r.after_value };
            break;
          }
          let pIndex = a.parameter;
          if (typeof pIndex !== 'number' || !Number.isInteger(pIndex)) {
            if (/^\d+$/.test(String(pIndex))) pIndex = Number(pIndex);
            else {
              const info = await bridge.command('get_device_parameters', { track_index: ti, device_index: a.device });
              const want = String(a.parameter).toLowerCase();
              const p = ((info.device && info.device.parameters) || []).find((x) => x.name.toLowerCase() === want);
              if (!p) throw new Error(`il dispositivo non ha il parametro "${a.parameter}"`);
              pIndex = p.index;
            }
          }
          const r = await bridge.command('set_device_parameter', {
            track_index: ti, device_index: a.device, parameter_index: pIndex, value: a.value,
          });
          if (r && typeof r.value === 'number') {
            detail = `ora ${Number(r.value.toFixed(3))} (prima ${Number(r.old_value.toFixed(3))})`;
            restore = { kind: 'param', trackName, target: { kind: 'track', index: ti }, device: a.device, parameter: pIndex, before: r.old_value, after: r.value };
          }
          break;
        }
        case 'set_volume':
        case 'set_pan':
        case 'set_send':
        case 'set_mute': {
          if (!maxLive || !maxLive.available) throw new Error('il mixer si regola solo con il dispositivo caricato in Live');
          // Le tracce vanno risolte adesso: quelle create prima nella stessa proposta hanno un indice nuovo.
          const target = a.target.kind === 'track' ? { kind: 'track', index: m.trackIndex(i, a.track) } : a.target;
          const r = await maxLive.request(a.type, { target, db: a.db, pan: a.pan, send: a.send, mute: a.mute });
          if (r && r.after != null) detail = `prima ${r.before}, ora ${r.after}`;
          const kind = { set_volume: 'volume', set_pan: 'panning', set_send: 'send', set_mute: 'mute' }[a.type];
          restore = {
            kind, target, send: a.send, before: r.before_value, after: r.after_value,
            trackName: target.kind === 'track' ? m.tracks[target.index].name : null,
          };
          break;
        }
        default:
          throw new Error(`tipo sconosciuto ${a.type}`);
      }
      results.push({ ok: true, detail, ...(restore ? { restore } : {}) });
    } catch (e) {
      results.push({ ok: false, error: e.message.replace(/^Azione \d+: /, '') });
      stopped = true;
    }
  }
  return results;
}

// Azioni che si possono togliere e rimettere con il confronto Prima/Dopo.
const RESTORABLE = new Set(['set_parameter', 'set_volume', 'set_pan', 'set_send', 'set_mute']);

module.exports = { plan, execute, parsePitch, ACTION_TYPES, MAX_ACTIONS, RESTORABLE };
