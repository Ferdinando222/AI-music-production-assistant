'use strict';
// Fase 3: modifiche al set. Claude non tocca mai Live direttamente: propone un elenco di azioni,
// l'utente le vede in anteprima e le esegue con Applica. Qui ci sono la verifica delle azioni
// (prima dell'anteprima), la descrizione in italiano e l'esecuzione tramite lo script AbletonMCP.

const { pitchName, beatsPerBar } = require('./live_context');

const MAX_ACTIONS = 60;
const MAX_NOTES = 2000;
const MAX_BEATS = 4096;

const ACTION_TYPES = [
  'create_midi_track', 'create_audio_track', 'rename_track', 'set_tempo',
  'create_clip', 'add_notes', 'replace_notes', 'rename_clip', 'delete_clip',
  'clip_to_arrangement', 'create_locator', 'load_device', 'set_parameter',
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
  throw new Error(`Azione ${i + 1}: ${msg}`);
}

function num(v) {
  return typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
}

function normNotes(i, raw) {
  if (!Array.isArray(raw)) fail(i, 'notes deve essere un elenco di note');
  if (raw.length > MAX_NOTES) fail(i, `troppe note (massimo ${MAX_NOTES})`);
  return raw.map((n, k) => {
    const pitch = parsePitch(n.pitch);
    const start = num(n.start != null ? n.start : n.start_time);
    const duration = num(n.duration);
    const velocity = n.velocity == null ? 100 : Math.round(num(n.velocity));
    if (!(pitch >= 0 && pitch <= 127)) fail(i, `nota ${k + 1}: altezza non valida (${n.pitch})`);
    if (!(start >= 0 && start < MAX_BEATS)) fail(i, `nota ${k + 1}: inizio non valido (${n.start})`);
    if (!(duration > 0 && duration <= MAX_BEATS)) fail(i, `nota ${k + 1}: durata non valida (${n.duration})`);
    if (!(velocity >= 1 && velocity <= 127)) fail(i, `nota ${k + 1}: velocity non valida (${n.velocity})`);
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
      if (!this.tracks[n]) fail(i, `la traccia ${n} non esiste`);
      return n;
    }
    if (typeof ref === 'string' && ref.trim()) {
      const want = ref.trim().toLowerCase();
      for (let k = this.tracks.length - 1; k >= 0; k--) if (this.tracks[k].name.toLowerCase() === want) return k;
      fail(i, `non trovo la traccia "${ref}"`);
    }
    fail(i, 'manca la traccia (track)');
    return -1;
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
  if (!Array.isArray(actions) || !actions.length) throw new Error('La proposta non contiene azioni');
  if (actions.length > MAX_ACTIONS) throw new Error(`Troppe azioni in una proposta (massimo ${MAX_ACTIONS})`);
  const m = new SetModel(snap);
  const out = [];

  actions.forEach((a, i) => {
    if (!a || !ACTION_TYPES.includes(a.type)) fail(i, `tipo sconosciuto "${a && a.type}"`);
    const x = { type: a.type };
    let text = '';
    let danger = false;
    const tname = (ti) => `"${m.tracks[ti].name}"`;
    const clipRef = () => {
      const ti = m.trackIndex(i, a.track);
      const slot = Math.round(num(a.slot));
      if (!(slot >= 0)) fail(i, 'manca lo slot della clip (slot)');
      if (slot >= m.tracks[ti].slots.length) fail(i, `la traccia ${tname(ti)} non ha lo slot ${slot}`);
      if (!m.tracks[ti].slots[slot]) fail(i, `nello slot ${slot} di ${tname(ti)} non c'e' una clip`);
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
        text = `Crea la traccia ${midi ? 'MIDI' : 'audio'}${x.name ? ` "${x.name}"` : ''} ${x.index < 0 || at === m.tracks.length - 1 ? 'in fondo' : `in posizione ${at}`}`;
        break;
      }
      case 'rename_track': {
        const ti = m.trackIndex(i, a.track);
        if (!a.name) fail(i, 'manca il nuovo nome (name)');
        x.track = a.track;
        x.name = String(a.name).slice(0, 100);
        text = `Rinomina la traccia ${tname(ti)} in "${x.name}"`;
        m.tracks[ti].name = x.name;
        break;
      }
      case 'set_tempo': {
        x.bpm = num(a.bpm);
        if (!(x.bpm >= 20 && x.bpm <= 999)) fail(i, 'tempo non valido (da 20 a 999 BPM)');
        text = `Imposta il tempo a ${x.bpm} BPM (ora ${m.tempo})`;
        m.tempo = x.bpm;
        break;
      }
      case 'create_clip': {
        const ti = m.trackIndex(i, a.track);
        if (!m.tracks[ti].midi) fail(i, `la traccia ${tname(ti)} e' audio: le clip MIDI vanno su una traccia MIDI`);
        let slot = a.slot == null ? m.firstFreeSlot(ti) : Math.round(num(a.slot));
        if (slot < 0) fail(i, `la traccia ${tname(ti)} non ha slot liberi`);
        if (!(slot >= 0) || slot >= m.tracks[ti].slots.length) fail(i, `la traccia ${tname(ti)} non ha lo slot ${a.slot}`);
        if (m.tracks[ti].slots[slot]) fail(i, `lo slot ${slot} di ${tname(ti)} e' gia' occupato da "${m.tracks[ti].slots[slot]}"`);
        const beats = a.length_beats != null ? num(a.length_beats) : num(a.length_bars) * m.bpb;
        if (!(beats > 0 && beats <= MAX_BEATS)) fail(i, 'lunghezza della clip non valida (length_bars)');
        x.track = a.track;
        x.slot = a.slot == null ? null : slot;
        x.length = beats;
        x.name = a.name ? String(a.name).slice(0, 100) : '';
        x.notes = a.notes ? normNotes(i, a.notes) : [];
        m.tracks[ti].slots[slot] = x.name || 'clip';
        const range = noteRange(x.notes);
        text = `Crea la clip${x.name ? ` "${x.name}"` : ''} su ${tname(ti)}, slot ${slot}, ${plural(beats / m.bpb, 'battuta', 'battute')}, ${plural(x.notes.length, 'nota', 'note')}${range ? ` (${range})` : ''}`;
        break;
      }
      case 'add_notes':
      case 'replace_notes': {
        const { ti, slot, clip } = clipRef();
        x.notes = normNotes(i, a.notes);
        const range = noteRange(x.notes);
        text = a.type === 'add_notes'
          ? `Aggiunge ${plural(x.notes.length, 'nota', 'note')}${range ? ` (${range})` : ''} alla clip "${clip}" (${tname(ti)}, slot ${slot})`
          : `Sostituisce le note della clip "${clip}" (${tname(ti)}, slot ${slot}) con ${plural(x.notes.length, 'nota', 'note')}${range ? ` (${range})` : ''}`;
        danger = a.type === 'replace_notes';
        break;
      }
      case 'rename_clip': {
        const { ti, slot, clip } = clipRef();
        if (!a.name) fail(i, 'manca il nuovo nome (name)');
        x.name = String(a.name).slice(0, 100);
        text = `Rinomina la clip "${clip}" (${tname(ti)}, slot ${slot}) in "${x.name}"`;
        m.tracks[ti].slots[slot] = x.name;
        break;
      }
      case 'delete_clip': {
        const { ti, slot, clip } = clipRef();
        text = `Elimina la clip "${clip}" (${tname(ti)}, slot ${slot})`;
        danger = true;
        m.tracks[ti].slots[slot] = null;
        break;
      }
      case 'clip_to_arrangement': {
        const { ti, slot, clip } = clipRef();
        x.bar = num(a.bar);
        if (!(x.bar >= 1 && x.bar <= 10000)) fail(i, 'battuta non valida (bar, da 1)');
        text = `Copia la clip "${clip}" di ${tname(ti)} in Arrangement alla battuta ${x.bar}`;
        break;
      }
      case 'create_locator': {
        x.bar = num(a.bar);
        if (!(x.bar >= 1 && x.bar <= 10000)) fail(i, 'battuta non valida (bar, da 1)');
        x.name = a.name ? String(a.name).slice(0, 100) : '';
        text = `Crea il locator${x.name ? ` "${x.name}"` : ''} alla battuta ${x.bar}`;
        break;
      }
      case 'load_device': {
        const ti = m.trackIndex(i, a.track);
        if (!a.path && !a.uri) fail(i, 'indica il dispositivo con path (es. "instruments/Wavetable") o uri');
        x.track = a.track;
        x.path = a.path ? String(a.path) : '';
        x.uri = a.uri ? String(a.uri) : '';
        const label = x.path ? x.path.split('/').filter(Boolean).pop() : x.uri;
        text = `Carica ${label} su ${tname(ti)}`;
        m.tracks[ti].devices.push(label);
        break;
      }
      case 'set_parameter': {
        const ti = m.trackIndex(i, a.track);
        const d = Math.round(num(a.device));
        if (!(d >= 0)) fail(i, 'manca il dispositivo (device, indice da 0)');
        if (d >= m.tracks[ti].devices.length) fail(i, `${tname(ti)} non ha il dispositivo ${d}`);
        if (a.parameter == null || a.parameter === '') fail(i, 'manca il parametro (parameter, indice o nome)');
        x.track = a.track;
        x.device = d;
        x.parameter = a.parameter;
        x.value = num(a.value);
        if (Number.isNaN(x.value)) fail(i, 'valore non valido (value)');
        text = `Imposta ${typeof a.parameter === 'number' ? `il parametro ${a.parameter}` : `"${a.parameter}"`} di ${m.tracks[ti].devices[d]} su ${tname(ti)} a ${x.value}`;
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
async function execute(items, bridge) {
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
          if (r && typeof r.value === 'number') detail = `ora ${Number(r.value.toFixed(3))} (prima ${Number(r.old_value.toFixed(3))})`;
          break;
        }
        default:
          throw new Error(`tipo sconosciuto ${a.type}`);
      }
      results.push({ ok: true, detail });
    } catch (e) {
      results.push({ ok: false, error: e.message.replace(/^Azione \d+: /, '') });
      stopped = true;
    }
  }
  return results;
}

module.exports = { plan, execute, parsePitch, ACTION_TYPES, MAX_ACTIONS };
