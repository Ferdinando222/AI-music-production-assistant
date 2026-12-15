'use strict';
// Test delle schede di sound design. Uso: node tests/profiles.test.js

const assert = require('assert');
const { profileFor, guideFor, pluginNote } = require('../device/lib/device_profiles');

const id = (class_name, name = '') => (profileFor({ class_name, name }) || {}).id;
assert.strictEqual(id('InstrumentVector'), 'wavetable');
assert.strictEqual(id('Drift'), 'drift');
assert.strictEqual(id('Operator'), 'operator');
assert.strictEqual(id('OriginalSimpler'), 'simpler');
assert.strictEqual(id('UltraAnalog'), 'analog');
assert.strictEqual(id('Eq8'), 'eq8');
assert.strictEqual(id('Compressor2'), 'compressor');
assert.strictEqual(id('GlueCompressor'), 'glue');
assert.strictEqual(id('Saturator'), 'saturator');
assert.strictEqual(id('Reverb'), 'reverb');
assert.strictEqual(id('Echo'), 'delay');
assert.strictEqual(id('AutoFilter2'), 'autofilter');
assert.strictEqual(id('PluginDevice', 'Serum'), 'serum');
assert.strictEqual(id('PluginDevice', 'Serum_x64'), 'serum');
assert.strictEqual(id('AuPluginDevice', 'Serum 2'), 'serum');
assert.strictEqual(id('PluginDevice', 'Vital'), undefined);

// Strumenti: scheda + regole generali. Effetti: solo la scheda. Plugin di terzi: regole generali.
assert.match(guideFor({ class_name: 'Drift' }), /^Scheda di Drift:[\s\S]*Regole generali di sound design/);
assert.ok(!guideFor({ class_name: 'Eq8' }).includes('Regole generali'));
assert.match(guideFor({ class_name: 'PluginDevice', name: 'Vital', type: 'instrument' }), /^Regole generali di sound design/);
// Serum: scheda dedicata (Serum 1 e 2) piu' le regole generali dei synth.
const serum = guideFor({ class_name: 'PluginDevice', name: 'Serum', type: 'instrument' });
assert.match(serum, /^Scheda di Serum \(Xfer Records\):/);
assert.match(serum, /Serum 2: tre oscillatori principali \(A, B, C\)/);
assert.match(serum, /Parametri da consigliare all'utente per la configurazione/);
assert.match(serum, /Regole generali di sound design/);

// Avviso per i plugin con pochi parametri configurati in Live.
assert.match(pluginNote({ class_name: 'PluginDevice', name: 'Serum' }, 1), /^Attenzione: di Serum Live mostra solo 1 parametro\. .*Configure/);
assert.strictEqual(pluginNote({ class_name: 'PluginDevice', name: 'Serum' }, 24), '', 'configurato: nessun avviso');
assert.strictEqual(pluginNote({ class_name: 'InstrumentVector', name: 'Wavetable' }, 1), '', 'solo per i plugin');
assert.strictEqual(guideFor({ class_name: 'PluginDevice', name: 'Valhalla', type: 'audio_effect' }), '');

console.log('Test delle schede passati.');

// Da capo a fondo: Serum appena caricato, con il solo "Device On" visibile.
(async () => {
  const { LiveTools } = require('../device/lib/tools');
  const fakeBridge = {
    command: async () => ({
      track_index: 2,
      device: { index: 1, name: 'Serum', class_name: 'PluginDevice', type: 'instrument', parameters: [{ index: 0, name: 'Device On', value: 1, min: 0, max: 1, value_string: 'On' }] },
    }),
  };
  const out = await new LiveTools(fakeBridge).run('get_device_parameters', { track_index: 2, device_index: 1 });
  assert.match(out.text, /^Device \[1\] "Serum" \(PluginDevice\) on track 2, 1 parameter\.\n\[0\] Device On = On/);
  assert.match(out.text, /\n\nAttenzione: di Serum Live mostra solo 1 parametro\./);
  assert.match(out.text, /\n\nScheda di Serum \(Xfer Records\):/);
  console.log('Test di Serum passati.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
