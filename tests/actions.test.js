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
assert.strictEqual(p[0].text, 'Create clip on "Kick", slot 1, 2 bars, 1 note (C1)');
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
  'Create MIDI track "Lead" at the end',
  'Create clip "Hook" on "Lead", slot 2, 1 bar, 0 notes',
  'Add 1 note (C4) to clip "Hook" ("Lead", slot 2)',
  'Delete clip "Groove" ("Kick", slot 0)',
]);
assert.strictEqual(p[3].danger, true, 'eliminare e\' segnalato');

assert.match(err([{ type: 'create_clip', track: 'Vox', length_bars: 1 }]), /Action 1: track "Vox" is audio/);
assert.match(err([{ type: 'add_notes', track: 'Kick', slot: 1, notes: [] }]), /slot 1 of "Kick" does not contain a clip/);
assert.match(err([{ type: 'rename_track', track: 'Synth', name: 'x' }]), /could not find track "Synth"/);
assert.match(err([{ type: 'create_clip', track: 'Kick', slot: 0, length_bars: 1 }]), /slot 0 of "Kick" is already occupied by "Groove"/);
assert.match(err([{ type: 'create_clip', track: 'Kick', length_bars: 1, notes: [{ pitch: 'H2', start: 0, duration: 1 }] }]), /note 1: invalid pitch/);
assert.match(err([{ type: 'set_tempo', bpm: 5 }]), /invalid tempo/);
assert.match(err([{ type: 'set_parameter', track: 'Kick', device: 3, parameter: 'Volume', value: 1 }]), /"Kick" does not have device 3/);
assert.match(err([{ type: 'explode' }]), /unknown type "explode"/);
assert.match(err([]), /proposal contains no actions/);

console.log('Test delle azioni passati.');
