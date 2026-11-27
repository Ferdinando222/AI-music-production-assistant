'use strict';
// Strumenti di lettura che Claude puo' usare durante una risposta (fase 2: solo lettura).
// Le stesse definizioni servono al motore Chiave API (tool use) e al motore Abbonamento (MCP).

const { summarize, headline, formatNotes, formatDevice, beatsPerBar } = require('./live_context');

const TOOLS = [
  {
    name: 'get_project_overview',
    description: 'Rilegge il progetto aperto in Ableton Live e restituisce il riassunto aggiornato: tempo, metro, tracce con dispositivi, clip in Session e in Arrangement, locator, return e master.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_clip_notes',
    description: 'Legge le note MIDI di una clip nella vista Session. Gli indici partono da 0, come nel riassunto del progetto.',
    input_schema: {
      type: 'object',
      properties: {
        track_index: { type: 'integer', description: 'Indice della traccia' },
        slot_index: { type: 'integer', description: 'Indice dello slot della clip' },
      },
      required: ['track_index', 'slot_index'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_arrangement_clip_notes',
    description: 'Legge le note MIDI di una clip in Arrangement. clip_index e\' il numero tra parentesi quadre nel riassunto, per quella traccia.',
    input_schema: {
      type: 'object',
      properties: {
        track_index: { type: 'integer', description: 'Indice della traccia' },
        clip_index: { type: 'integer', description: 'Indice della clip in Arrangement su quella traccia' },
      },
      required: ['track_index', 'clip_index'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_device_parameters',
    description: 'Legge tutti i parametri di un dispositivo (strumento o effetto) su una traccia, con il valore attuale come lo mostra Live.',
    input_schema: {
      type: 'object',
      properties: {
        track_index: { type: 'integer', description: 'Indice della traccia' },
        device_index: { type: 'integer', description: 'Indice del dispositivo sulla traccia' },
      },
      required: ['track_index', 'device_index'],
      additionalProperties: false,
    },
  },
];

function int(v, name) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} deve essere un numero intero da 0 in su`);
  return n;
}

class LiveTools {
  constructor(bridge) {
    this.bridge = bridge;
    this.lastSnapshot = null;
    this.lastSnapshotAt = 0;
  }

  async snapshot({ notes = false } = {}) {
    const snap = await this.bridge.command('get_session_snapshot', { include_notes: notes, include_params: false });
    if (!notes) {
      this.lastSnapshot = snap;
      this.lastSnapshotAt = Date.now();
    }
    return snap;
  }

  async status() {
    try {
      const snap = await this.snapshot();
      return { connected: true, headline: headline(snap) };
    } catch (e) {
      return { connected: false, error: e.message };
    }
  }

  async overviewText() {
    return summarize(await this.snapshot());
  }

  async bpb() {
    if (this.lastSnapshot && Date.now() - this.lastSnapshotAt < 60000) return beatsPerBar(this.lastSnapshot.session);
    const info = await this.bridge.command('get_session_info');
    return beatsPerBar(info);
  }

  trackName(i) {
    const t = this.lastSnapshot && (this.lastSnapshot.tracks || [])[i];
    return t ? `"${t.name}"` : `traccia ${i}`;
  }

  // Etichetta breve per l'interfaccia ("Leggo le note di ...").
  label(name, input) {
    const i = input || {};
    switch (name) {
      case 'get_project_overview': return 'Rileggo il progetto';
      case 'get_clip_notes': return `Leggo le note: ${this.trackName(i.track_index)}, slot ${i.slot_index}`;
      case 'get_arrangement_clip_notes': return `Leggo le note in Arrangement: ${this.trackName(i.track_index)}, clip ${i.clip_index}`;
      case 'get_device_parameters': return `Leggo i parametri: ${this.trackName(i.track_index)}, dispositivo ${i.device_index}`;
      default: return name;
    }
  }

  // Esegue uno strumento e restituisce { text, isError }.
  async run(name, input = {}) {
    try {
      switch (name) {
        case 'get_project_overview':
          return { text: await this.overviewText() };
        case 'get_clip_notes': {
          const t = int(input.track_index, 'track_index');
          const sl = int(input.slot_index, 'slot_index');
          const info = await this.bridge.command('get_clip_notes', { track_index: t, clip_index: sl });
          return { text: formatNotes(info, await this.bpb(), `(traccia ${t}, slot ${sl})`) };
        }
        case 'get_arrangement_clip_notes': {
          const t = int(input.track_index, 'track_index');
          const c = int(input.clip_index, 'clip_index');
          const snap = await this.snapshot({ notes: true });
          const track = (snap.tracks || [])[t];
          if (!track) throw new Error(`La traccia ${t} non esiste`);
          const clip = (track.arrangement_clips || [])[c];
          if (!clip) throw new Error(`La traccia ${t} non ha la clip ${c} in Arrangement`);
          if (!clip.is_midi_clip) throw new Error('Questa clip e\' audio, non ha note MIDI');
          return { text: formatNotes(clip, beatsPerBar(snap.session), `(traccia ${t}, Arrangement clip ${c})`) };
        }
        case 'get_device_parameters': {
          const t = int(input.track_index, 'track_index');
          const d = int(input.device_index, 'device_index');
          const info = await this.bridge.command('get_device_parameters', { track_index: t, device_index: d });
          return { text: formatDevice(info) };
        }
        default:
          return { text: `Strumento sconosciuto: ${name}`, isError: true };
      }
    } catch (e) {
      return { text: e.message, isError: true };
    }
  }
}

module.exports = { TOOLS, LiveTools };
