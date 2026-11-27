'use strict';
// Strumenti di lettura che Claude puo' usare durante una risposta (fase 2: solo lettura).
// Le stesse definizioni servono al motore Chiave API (tool use) e al motore Abbonamento (MCP).

const { summarize, headline, formatNotes, formatDevice, beatsPerBar } = require('./live_context');
const { ACTION_TYPES } = require('./actions');

const READ_TOOLS = [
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
  {
    name: 'browse_library',
    description: 'Elenca il contenuto del browser di Live a un percorso: categorie "instruments", "drums", "sounds", "audio_effects", "midi_effects", poi sottocartelle separate da "/" (es. "instruments/Wavetable"). Serve a trovare il percorso esatto di uno strumento, effetto o preset da caricare con load_device.',
    input_schema: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Percorso nel browser, es. "audio_effects" o "instruments/Drift"' } },
      required: ['path'],
      additionalProperties: false,
    },
  },
];

const NOTE_SCHEMA = {
  type: 'array',
  description: 'Note MIDI. pitch: numero MIDI o nome (convenzione di Live, C3 = 60). start e duration in beat (quarti) dall\'inizio della clip. velocity 1-127.',
  items: {
    type: 'object',
    properties: {
      pitch: { description: 'Numero MIDI (0-127) o nome come "C3", "F#1"' },
      start: { type: 'number' },
      duration: { type: 'number' },
      velocity: { type: 'integer' },
    },
    required: ['pitch', 'start', 'duration'],
  },
};

const PROPOSE_TOOL = {
  name: 'propose_changes',
  description: [
    'Propone modifiche al set di Live. Le modifiche NON vengono eseguite subito: l\'utente le vede in anteprima e le esegue con il pulsante Applica (oppure le scarta).',
    'Metti tutte le azioni di una richiesta in una sola proposta. Le azioni si eseguono in ordine e la prima che fallisce ferma le successive.',
    'Tipi di azione e campi:',
    '- create_midi_track {name, index?} / create_audio_track {name, index?}: senza index la traccia va in fondo.',
    '- rename_track {track, name}',
    '- set_tempo {bpm}',
    '- create_clip {track, slot?, length_bars, name?, notes?}: clip MIDI in Session; senza slot usa il primo libero.',
    '- add_notes {track, slot, notes} / replace_notes {track, slot, notes}',
    '- rename_clip {track, slot, name} / delete_clip {track, slot}',
    '- clip_to_arrangement {track, slot, bar}: copia una clip di Session in Arrangement alla battuta indicata (1 = inizio).',
    '- create_locator {name, bar}',
    '- load_device {track, path}: path nel browser di Live, es. "instruments/Wavetable", "audio_effects/EQ Eight", "drums/909 Core Kit.adg". Se non sei sicuro del nome, usa prima browse_library.',
    '- set_parameter {track, device, parameter, value}: device e\' l\'indice del dispositivo sulla traccia, parameter l\'indice o il nome esatto, value nel campo da min a max letto con get_device_parameters.',
    'track: nome della traccia (consigliato, vale anche per quelle create nella stessa proposta) oppure indice da 0.',
  ].join('\n'),
  input_schema: {
    type: 'object',
    properties: {
      summary: { type: 'string', description: 'Una riga che riassume la proposta, es. "Basso e batteria per il drop"' },
      actions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ACTION_TYPES },
            track: { description: 'Nome della traccia o indice da 0' },
            name: { type: 'string' },
            index: { type: 'integer' },
            slot: { type: 'integer' },
            length_bars: { type: 'number' },
            notes: NOTE_SCHEMA,
            bpm: { type: 'number' },
            bar: { type: 'number' },
            path: { type: 'string' },
            uri: { type: 'string' },
            device: { type: 'integer' },
            parameter: { description: 'Indice o nome del parametro' },
            value: { type: 'number' },
          },
          required: ['type'],
        },
      },
    },
    required: ['summary', 'actions'],
  },
};

const TOOLS = [...READ_TOOLS, PROPOSE_TOOL];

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
      case 'browse_library': return `Cerco nel browser: ${i.path || ''}`;
      case 'propose_changes': return 'Preparo le modifiche';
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
        case 'browse_library': {
          const p = String(input.path || '').trim();
          if (!p) throw new Error('Indica un percorso, es. "instruments"');
          const r = await this.bridge.command('get_browser_items_at_path', { path: p });
          if (r && r.error) {
            const cats = r.available_categories ? ` Categorie disponibili: ${r.available_categories.join(', ')}.` : '';
            throw new Error(`${r.error}.${cats}`);
          }
          const items = (r && r.items) || [];
          const limit = 200;
          const rows = items.slice(0, limit).map((it) => `${it.is_folder ? '[cartella]' : '[elemento]'} ${it.name}${it.is_loadable ? ' · caricabile' : ''}`);
          return { text: [`Browser: ${p} (${items.length} elementi)`, ...rows, items.length > limit ? `(altri ${items.length - limit})` : ''].filter(Boolean).join('\n') };
        }
        default:
          return { text: `Strumento sconosciuto: ${name}`, isError: true };
      }
    } catch (e) {
      return { text: e.message, isError: true };
    }
  }
}

module.exports = { TOOLS, READ_TOOLS, PROPOSE_TOOL, LiveTools };
