'use strict';
// Finto script AbletonMCP per i test: risponde sulla porta TCP come quello vero dentro Live
// (JSON senza separatori). Spezza apposta le risposte in piu' pezzi, anche a meta' di un
// carattere accentato, per provare che il ponte le ricompone bene.

const net = require('net');

const notesBass = [
  { pitch: 36, start_time: 0, duration: 0.5, velocity: 110, mute: false },
  { pitch: 36, start_time: 1.5, duration: 0.5, velocity: 96, mute: false },
  { pitch: 43, start_time: 2, duration: 1, velocity: 100, mute: false },
  { pitch: 41, start_time: 3, duration: 0.75, velocity: 90, mute: false },
];

function snapshot(includeNotes) {
  const clip = (name, length, extra = {}) => ({ name, length, is_midi_clip: true, is_audio_clip: false, is_playing: false, ...extra });
  return {
    schema: 'ableton_mcp_snapshot_v2',
    session: { tempo: 124, signature_numerator: 4, signature_denominator: 4, track_count: 4, song_length: 256, is_playing: false, loop: false, loop_start: 0, loop_length: 16 },
    tracks: [
      {
        index: 0, name: 'Kick', is_midi_track: true, is_audio_track: false, mute: false, solo: false, arm: false, volume: 0.85, panning: 0,
        sends: [{ index: 0, name: 'A-Reverb', value: 0 }],
        clip_slots: [{ index: 0, has_clip: true, clip: clip('Kick 4/4', 4) }, { index: 1, has_clip: false, clip: null }],
        devices: [{ index: 0, name: 'Drum Rack', class_name: 'DrumGroupDevice' }],
        arrangement_clips: [{ name: 'Kick 4/4', start_time: 32, end_time: 96, length: 64, is_midi_clip: true, ...(includeNotes ? { notes: [{ pitch: 36, start_time: 0, duration: 0.25, velocity: 120 }], note_count: 1 } : {}) }],
      },
      {
        index: 1, name: 'Basso è', is_midi_track: true, is_audio_track: false, mute: false, solo: false, arm: false, volume: 0.8, panning: 0,
        sends: [],
        clip_slots: [{ index: 0, has_clip: true, clip: clip('Bass drop', 4, includeNotes ? { notes: notesBass, note_count: 4 } : {}) }],
        devices: [{ index: 0, name: 'Wavetable', class_name: 'InstrumentVector' }, { index: 1, name: 'EQ Eight', class_name: 'Eq8' }],
        arrangement_clips: [],
      },
      {
        index: 2, name: 'Pad', is_midi_track: true, is_audio_track: false, mute: true, solo: false, arm: false, volume: 0.7, panning: -0.2,
        sends: [{ index: 0, name: 'A-Reverb', value: 0.35 }],
        clip_slots: [], devices: [{ index: 0, name: 'Drift', class_name: 'Drift' }], arrangement_clips: [],
      },
      {
        index: 3, name: 'Vox', is_midi_track: false, is_audio_track: true, mute: false, solo: false, arm: false, volume: 0.85, panning: 0,
        sends: [], clip_slots: [], devices: [], arrangement_clips: [],
      },
    ],
    scenes: [{ index: 0, name: 'Drop' }, { index: 1, name: '' }],
    return_tracks: [{ index: 0, name: 'A-Reverb', devices: [{ name: 'Reverb' }] }],
    master_track: { volume: 0.85, devices: [{ name: 'Limiter' }] },
    cue_points: [{ name: 'Intro', time: 0 }, { name: 'Drop', time: 64 }],
  };
}

function handle(cmd) {
  const p = cmd.params || {};
  switch (cmd.type) {
    case 'get_session_snapshot':
      return snapshot(p.include_notes);
    case 'get_session_info':
      return snapshot(false).session;
    case 'get_clip_notes':
      if (p.track_index !== 1 || p.clip_index !== 0) throw new Error('No clip in slot');
      return { track_index: 1, clip_index: 0, clip_name: 'Bass drop', length: 4, note_count: 4, notes: notesBass };
    case 'get_device_parameters':
      if (p.track_index !== 1 || p.device_index !== 0) throw new Error('Device index out of range');
      return {
        track_index: 1,
        device: {
          index: 0, name: 'Wavetable', class_name: 'InstrumentVector',
          parameters: [
            { index: 0, name: 'Device On', value: 1, min: 0, max: 1, value_string: 'On' },
            { index: 1, name: 'Filter 1 Freq', value: 0.53, min: 0, max: 1, value_string: '1.20 kHz' },
          ],
        },
      };
    default:
      throw new Error(`Unknown command: ${cmd.type}`);
  }
}

function startMockLive(port = 0) {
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
        resp = { status: 'success', result: handle(cmd) };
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
  return new Promise((resolve) => {
    // close() chiude anche i collegamenti aperti, come quando si spegne Live.
    const close = () => new Promise((r) => {
      server.close(() => r());
      for (const s of sockets) s.destroy();
    });
    server.listen(port, '127.0.0.1', () => resolve({ port: server.address().port, log, close, server }));
  });
}

module.exports = { startMockLive };
