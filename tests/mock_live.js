'use strict';
// Finto script AbletonMCP per i test: risponde sulla porta TCP come quello vero dentro Live
// (JSON senza separatori) e tiene uno stato del set che cambia con le azioni.
// Spezza apposta le risposte in piu' pezzi, anche a meta' di un carattere accentato,
// per provare che il ponte le ricompone bene.

const net = require('net');
const { display, range, quantized } = require('./param_display');

const SLOTS = 8;

function emptySlots() {
  return new Array(SLOTS).fill(null);
}

function initialState() {
  const slots = (list) => {
    const s = emptySlots();
    list.forEach(([i, clip]) => { s[i] = clip; });
    return s;
  };
  return {
    tempo: 124,
    cues: [{ name: 'Intro', time: 0 }, { name: 'Drop', time: 64 }],
    scenes: [{ name: 'Drop' }, ...new Array(SLOTS - 1).fill(0).map(() => ({ name: '' }))],
    tracks: [
      {
        name: 'Kick', midi: true, mute: false, volume: 0.85, panning: 0, sends: [{ index: 0, name: 'A-Reverb', value: 0 }],
        slots: slots([[0, { name: 'Kick 4/4', length: 4, notes: [{ pitch: 36, start_time: 0, duration: 0.25, velocity: 120, mute: false }] }]]),
        devices: [{ name: 'Drum Rack', class_name: 'DrumGroupDevice', params: [] }],
        arrangement: [{ name: 'Kick 4/4', start_time: 32, end_time: 96, length: 64, notes: [{ pitch: 36, start_time: 0, duration: 0.25, velocity: 120 }] }],
      },
      {
        name: 'Basso è', midi: true, mute: false, volume: 0.8, panning: 0, sends: [],
        slots: slots([[0, { name: 'Bass drop', length: 4, notes: [
          { pitch: 36, start_time: 0, duration: 0.5, velocity: 110, mute: false },
          { pitch: 36, start_time: 1.5, duration: 0.5, velocity: 96, mute: false },
          { pitch: 43, start_time: 2, duration: 1, velocity: 100, mute: false },
          { pitch: 41, start_time: 3, duration: 0.75, velocity: 90, mute: false },
        ] }]]),
        devices: [
          { name: 'Wavetable', class_name: 'InstrumentVector', type: 'instrument', params: [
            { name: 'Device On', kind: 'onoff', value: 1 },
            { name: 'Filter 1 Freq', kind: 'freq', value: 0.5927 },
            { name: 'Filter 1 Res', kind: 'percent', value: 0.2 },
            { name: 'Amp Attack', kind: 'time', value: 0 },
            { name: 'Filter 1 Type', kind: 'enum', items: ['Lowpass', 'Highpass', 'Bandpass', 'Notch', 'Morph'], value: 0 },
          ] },
          { name: 'EQ Eight', class_name: 'Eq8', params: [] },
        ],
        arrangement: [],
      },
      { name: 'Pad', midi: true, mute: true, volume: 0.7, panning: -0.2, sends: [{ index: 0, name: 'A-Reverb', value: 0.35 }], slots: emptySlots(), devices: [{ name: 'Drift', class_name: 'Drift', params: [] }], arrangement: [] },
      { name: 'Vox', midi: false, mute: false, volume: 0.85, panning: 0, sends: [], slots: emptySlots(), devices: [], arrangement: [] },
    ],
  };
}

const BROWSER = {
  instruments: [
    { name: 'Drift', is_folder: true, is_device: true, is_loadable: true, uri: 'query:Synths#Drift' },
    { name: 'Wavetable', is_folder: true, is_device: true, is_loadable: true, uri: 'query:Synths#Wavetable' },
  ],
  audio_effects: [
    { name: 'Compressor', is_folder: true, is_device: true, is_loadable: true, uri: 'query:AudioFx#Compressor' },
    { name: 'EQ Eight', is_folder: true, is_device: true, is_loadable: true, uri: 'query:AudioFx#EQ%20Eight' },
  ],
};

function createLive() {
  const st = initialState();
  // Mixer: una traccia return e il master; ogni traccia ha una mandata per ogni return.
  st.returns = [{ name: 'A-Reverb', volume: 0.85, panning: 0, mute: false, solo: false, sends: [] }];
  st.master = { name: 'Master', volume: 0.85, panning: 0 };
  const normSends = (t) => {
    t.sends = st.returns.map((r, i) => ({ index: i, name: r.name, value: ((t.sends || []).find((s) => s.index === i) || {}).value || 0 }));
    t.solo = Boolean(t.solo);
  };
  st.tracks.forEach(normSends);

  const track = (i) => {
    const t = st.tracks[i];
    if (!t) throw new Error('Track index out of range');
    return t;
  };
  const slotOf = (ti, ci) => {
    const t = track(ti);
    if (ci < 0 || ci >= t.slots.length) throw new Error('Clip index out of range');
    return t;
  };
  const clipOf = (ti, ci) => {
    const t = slotOf(ti, ci);
    if (!t.slots[ci]) throw new Error('No clip in slot');
    return t.slots[ci];
  };
  const serializeClip = (c, withNotes) => ({
    name: c.name, length: c.length, is_midi_clip: true, is_audio_clip: false, is_playing: false,
    ...(withNotes ? { notes: c.notes, note_count: c.notes.length } : {}),
  });

  function snapshot(includeNotes) {
    return {
      schema: 'ableton_mcp_snapshot_v2',
      session: { tempo: st.tempo, signature_numerator: 4, signature_denominator: 4, track_count: st.tracks.length, song_length: 256, is_playing: false, loop: false, loop_start: 0, loop_length: 16 },
      tracks: st.tracks.map((t, index) => ({
        index, name: t.name, is_midi_track: t.midi, is_audio_track: !t.midi, mute: t.mute, solo: false, arm: false, volume: t.volume, panning: t.panning, sends: t.sends,
        clip_slots: t.slots.map((c, i) => ({ index: i, has_clip: Boolean(c), clip: c ? serializeClip(c, includeNotes) : null })),
        devices: t.devices.map((d, i) => ({ index: i, name: d.name, class_name: d.class_name })),
        arrangement_clips: t.arrangement.map((c) => ({ name: c.name, start_time: c.start_time, end_time: c.end_time, length: c.length, is_midi_clip: true, ...(includeNotes ? { notes: c.notes, note_count: c.notes.length } : {}) })),
      })),
      scenes: st.scenes.map((s, index) => ({ index, name: s.name })),
      return_tracks: st.returns.map((r, index) => ({ index, name: r.name, devices: [{ name: 'Reverb' }] })),
      master_track: { volume: st.master.volume, devices: [{ name: 'Limiter' }] },
      cue_points: st.cues.slice().sort((a, b) => a.time - b.time),
    };
  }

  function handle(cmd) {
    const p = cmd.params || {};
    switch (cmd.type) {
      case 'get_session_snapshot': return snapshot(p.include_notes);
      case 'get_session_info': return snapshot(false).session;
      case 'get_clip_notes': {
        const c = clipOf(p.track_index, p.clip_index);
        return { track_index: p.track_index, clip_index: p.clip_index, clip_name: c.name, length: c.length, note_count: c.notes.length, notes: c.notes };
      }
      case 'get_device_parameters': {
        const t = track(p.track_index);
        const d = t.devices[p.device_index];
        if (!d) throw new Error('Device index out of range');
        return {
          track_index: p.track_index,
          device: {
            index: p.device_index, name: d.name, class_name: d.class_name, type: d.type,
            parameters: d.params.map((x, index) => ({ index, name: x.name, value: x.value, ...range(x), is_quantized: quantized(x), value_string: display(x, x.value) })),
          },
        };
      }
      case 'create_midi_track':
      case 'create_audio_track': {
        const midi = cmd.type === 'create_midi_track';
        const t = { name: `${st.tracks.length + 1}-${midi ? 'MIDI' : 'Audio'}`, midi, mute: false, volume: 0.85, panning: 0, sends: [], slots: emptySlots(), devices: [], arrangement: [] };
        const index = p.index == null || p.index < 0 ? st.tracks.length : p.index;
        normSends(t);
        st.tracks.splice(index, 0, t);
        return { index, name: t.name };
      }
      case 'set_track_name': track(p.track_index).name = p.name; return { name: p.name };
      case 'set_tempo': st.tempo = p.tempo; return { tempo: st.tempo };
      case 'create_clip': {
        const t = slotOf(p.track_index, p.clip_index);
        if (t.slots[p.clip_index]) throw new Error('Clip slot already has a clip');
        t.slots[p.clip_index] = { name: '', length: p.length, notes: [] };
        return { name: '', length: p.length };
      }
      case 'set_clip_name': clipOf(p.track_index, p.clip_index).name = p.name; return { name: p.name };
      case 'add_notes_to_clip': clipOf(p.track_index, p.clip_index).notes.push(...p.notes); return { note_count: p.notes.length };
      case 'clear_notes_from_clip': clipOf(p.track_index, p.clip_index).notes = []; return {};
      case 'delete_clip': clipOf(p.track_index, p.clip_index); track(p.track_index).slots[p.clip_index] = null; return {};
      case 'duplicate_session_clip_to_arrangement': {
        const c = clipOf(p.track_index, p.clip_index);
        track(p.track_index).arrangement.push({ name: c.name, start_time: p.destination_time, end_time: p.destination_time + c.length, length: c.length, notes: c.notes.slice() });
        return { success: true };
      }
      case 'create_locator': {
        const existing = st.cues.find((c) => Math.abs(c.time - p.time) < 1e-3);
        if (existing) existing.name = p.name;
        else st.cues.push({ name: p.name, time: p.time });
        return { success: true, time: p.time, name: p.name };
      }
      case 'get_browser_items_at_path': {
        const items = BROWSER[p.path];
        if (!items) return { path: p.path, error: `Unknown or unavailable category: ${p.path}`, available_categories: Object.keys(BROWSER), items: [] };
        return { path: p.path, items };
      }
      case 'load_instrument_or_effect': {
        const all = [...BROWSER.instruments, ...BROWSER.audio_effects];
        const it = all.find((x) => x.uri === p.uri);
        if (!it) throw new Error(`Browser item with URI '${p.uri}' not found`);
        track(p.track_index).devices.push({ name: it.name, class_name: it.name.replace(/\s/g, ''), params: [] });
        return { loaded: true, item_name: it.name };
      }
      case 'set_device_parameter': {
        const d = track(p.track_index).devices[p.device_index];
        if (!d) throw new Error('Device index out of range');
        const prm = d.params[p.parameter_index];
        if (!prm) throw new Error('Parameter index out of range');
        const old = prm.value;
        prm.value = p.value;
        return { name: prm.name, old_value: old, value: p.value, ...range(prm) };
      }
      default:
        throw new Error(`Unknown command: ${cmd.type}`);
    }
  }
  return { st, handle };
}

function startMockLive(port = 0) {
  const live = createLive();
  const log = [];
  const sockets = new Set();
  const server = net.createServer((sock) => {
    sockets.add(sock);
    sock.on('close', () => sockets.delete(sock));
    let buf = Buffer.alloc(0);
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      let cmd;
      try {
        cmd = JSON.parse(buf.toString('utf8'));
      } catch (_) {
        return;
      }
      buf = Buffer.alloc(0);
      log.push(cmd);
      let resp;
      try {
        resp = { status: 'success', result: live.handle(cmd) };
      } catch (e) {
        resp = { status: 'error', message: e.message };
      }
      const out = Buffer.from(JSON.stringify(resp), 'utf8');
      // Spezza la risposta in tre pezzi; il primo taglio cade dentro la "è" se c'e'.
      const cut = out.indexOf(Buffer.from('è')) + 1 || Math.floor(out.length / 3);
      const parts = [out.subarray(0, cut), out.subarray(cut, cut + 40), out.subarray(cut + 40)];
      parts.forEach((part, i) => setTimeout(() => sock.write(part), i * 5));
    });
    sock.on('error', () => {});
  });
  // close() chiude anche i collegamenti aperti, come quando si spegne Live.
  const close = () => new Promise((r) => {
    server.close(() => r());
    for (const s of sockets) s.destroy();
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve({ port: server.address().port, log, state: live.st, close, server }));
  });
}

module.exports = { startMockLive };
