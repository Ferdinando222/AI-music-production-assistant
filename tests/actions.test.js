'use strict';
// Test della verifica delle proposte (senza Live). Uso: node tests/actions.test.js

const assert = require('assert');
const { plan, parsePitch } = require('../device/lib/actions');

assert.strictEqual(parsePitch('C3'), 60);
assert.strictEqual(parsePitch('F#1'), 42);
assert.strictEqual(parsePitch('Bb2'), 58);
assert.strictEqual(parsePitch('C-2'), 0);
assert.strictEqual(parsePitch(64), 64);
assert.ok(Number.isNaN(parsePitch('H2')));

const snap = {
  session: { tempo: 120, signature_numerator: 3, signature_denominator: 4 },
  scenes: [{}, {}, {}, {}],
  tracks: [
    { name: 'Kick', is_midi_track: true, clip_slots: [{ index: 0, has_clip: true, clip: { name: 'Groove' } }, { index: 1, has_clip: false }, { index: 2, has_clip: false }, { index: 3, has_clip: false }], devices: [{ name: 'Drum Rack' }] },
    { name: 'Vox', is_midi_track: false, clip_slots: [], devices: [] },
  ],
};

const err = (actions) => {
  try {
    plan(actions, snap);
  } catch (e) {
    return e.message;
  }
  return null;
};

// Slot libero scelto da solo, lunghezza in battute col metro 3/4.
let p = plan([{ type: 'create_clip', track: 'kick', length_bars: 2, notes: [{ pitch: 'C1', start: 0, duration: 0.25 }] }], snap);
assert.strictEqual(p[0].text, 'Crea la clip su "Kick", slot 1, 2 battute, 1 nota (C1)');
assert.strictEqual(p[0].action.length, 6);
assert.deepStrictEqual(p[0].action.notes[0], { pitch: 36, start_time: 0, duration: 0.25, velocity: 100, mute: false });

// Una traccia creata nella stessa proposta si puo' usare per nome.
p = plan([
  { type: 'create_midi_track', name: 'Lead' },
  { type: 'create_clip', track: 'Lead', slot: 2, length_bars: 1, name: 'Hook' },
  { type: 'add_notes', track: 'Lead', slot: 2, notes: [{ pitch: 72, start: 0, duration: 1 }] },
  { type: 'delete_clip', track: 0, slot: 0 },
], snap);
assert.deepStrictEqual(p.map((x) => x.text), [
  'Crea la traccia MIDI "Lead" in fondo',
  'Crea la clip "Hook" su "Lead", slot 2, 1 battuta, 0 note',
  'Aggiunge 1 nota (C4) alla clip "Hook" ("Lead", slot 2)',
  'Elimina la clip "Groove" ("Kick", slot 0)',
]);
assert.strictEqual(p[3].danger, true, 'eliminare e\' segnalato');

assert.match(err([{ type: 'create_clip', track: 'Vox', length_bars: 1 }]), /Azione 1: la traccia "Vox" e' audio/);
assert.match(err([{ type: 'add_notes', track: 'Kick', slot: 1, notes: [] }]), /nello slot 1 di "Kick" non c'e' una clip/);
assert.match(err([{ type: 'rename_track', track: 'Synth', name: 'x' }]), /non trovo la traccia "Synth"/);
assert.match(err([{ type: 'create_clip', track: 'Kick', slot: 0, length_bars: 1 }]), /slot 0 di "Kick" e' gia' occupato da "Groove"/);
assert.match(err([{ type: 'create_clip', track: 'Kick', length_bars: 1, notes: [{ pitch: 'H2', start: 0, duration: 1 }] }]), /nota 1: altezza non valida/);
assert.match(err([{ type: 'set_tempo', bpm: 5 }]), /tempo non valido/);
assert.match(err([{ type: 'set_parameter', track: 'Kick', device: 3, parameter: 'Volume', value: 1 }]), /"Kick" non ha il dispositivo 3/);
assert.match(err([{ type: 'explode' }]), /tipo sconosciuto "explode"/);
assert.match(err([]), /non contiene azioni/);

console.log('Test delle azioni passati.');
