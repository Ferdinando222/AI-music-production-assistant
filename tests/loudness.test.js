'use strict';
// Verifica delle misure del mix: simula quello che fa Max (biquad~ con i coefficienti
// K-weighting, quadrato, medie su 100 ms) e controlla i risultati con i casi di test EBU.
// Uso: node tests/loudness.test.js

const assert = require('assert');
const { kWeighting, analyze, MixMeter } = require('../device/lib/loudness');
const { simulate } = require('./sim_audio');

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} invece di ${b} (tolleranza ${tol})`);

// 1. A 48 kHz i coefficienti coincidono con quelli pubblicati in ITU-R BS.1770.
const k48 = kWeighting(48000);
[1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]
  .forEach((v, i) => close(k48.stage1[i], v, 1e-9, `stadio 1, coefficiente ${i}`));
[1, -2, 1, -1.99004745483398, 0.99007225036621]
  .forEach((v, i) => close(k48.stage2[i], v, 1e-9, `stadio 2, coefficiente ${i}`));

const { dbfs } = require('./sim_audio');

for (const fs of [44100, 48000, 96000]) {
  // 2. Seno a 0 dBFS su un solo canale: -3,01 LUFS (BS.1770).
  let r = analyze(simulate(fs, [{ seconds: 10, ampL: 1, ampR: 0 }]));
  close(r.integrated, -3.01, 0.05, `${fs} Hz, seno 0 dBFS su L`);

  // 3. EBU Tech 3341, caso 1: seno stereo a -23 dBFS = -23 LUFS.
  r = analyze(simulate(fs, [{ seconds: 20, ampL: dbfs(-23), ampR: dbfs(-23) }]));
  close(r.integrated, -23, 0.1, `${fs} Hz, seno stereo -23 dBFS`);
  close(r.shortTermMax, -23, 0.1, 'short-term');
  close(r.peak, -23, 0.01, 'picco');
  close(r.correlation, 1, 1e-6, 'correlazione di L = R');
}

// 4. EBU Tech 3341, caso 3: -36 / -23 / -36 dBFS per 10 / 60 / 10 s = -23 LUFS (gating relativo).
let r = analyze(simulate(48000, [
  { seconds: 10, ampL: dbfs(-36), ampR: dbfs(-36) },
  { seconds: 60, ampL: dbfs(-23), ampR: dbfs(-23) },
  { seconds: 10, ampL: dbfs(-36), ampR: dbfs(-36) },
]));
close(r.integrated, -23, 0.1, 'gating relativo');

// 5. Il silenzio non abbassa il loudness integrato (gating assoluto a -70 LUFS).
r = analyze(simulate(48000, [{ seconds: 10, ampL: dbfs(-20), ampR: dbfs(-20) }, { seconds: 10, ampL: 0, ampR: 0 }]));
close(r.integrated, -20, 0.1, 'gating assoluto');

// 6. EBU Tech 3342, caso 1: 20 s a -20 dBFS poi 20 s a -30 dBFS = LRA 10 LU.
r = analyze(simulate(48000, [{ seconds: 20, ampL: dbfs(-20), ampR: dbfs(-20) }, { seconds: 20, ampL: dbfs(-30), ampR: dbfs(-30) }]));
close(r.lra, 10, 1, 'loudness range');

// 7. Stereo: L in controfase con R, e un segnale solo a sinistra.
r = analyze(simulate(48000, [{ seconds: 5, ampL: 0.5, ampR: 0.5, phaseR: Math.PI }]));
close(r.correlation, -1, 1e-6, 'controfase');
assert.ok(r.sideToMidDb > 60, 'in controfase il Side domina');
close(r.peak, -6.02, 0.01, 'picco a 0,5');
r = analyze(simulate(48000, [{ seconds: 5, ampL: 0.5, ampR: 0.25 }]));
close(r.balanceDb, 6.02, 0.01, 'bilanciamento L/R');

// 8. Il misuratore in tempo reale e la cattura.
const m = new MixMeter();
let got = null;
m.onResult = (res) => { got = res; };
m.start('mix');
for (const b of simulate(48000, [{ seconds: 5, ampL: dbfs(-23), ampR: dbfs(-23) }])) {
  m.push([b.msL, b.msR, b.peakL, b.peakR, b.LL, b.RR, b.LR, ...b.bands]);
}
const live = m.live();
close(live.shortTerm, -23, 0.1, 'short-term in tempo reale');
close(live.momentary, -23, 0.1, 'momentary in tempo reale');
const res = m.stop();
assert.strictEqual(got, res);
close(res.integrated, -23, 0.1, 'cattura');
assert.strictEqual(res.seconds, 5);
assert.ok(res.bands.every((b) => Math.abs(b.db) < 1e-9), 'bande uguali = piatte');
assert.strictEqual(m.results.mix, res);
m.push([1, 2, 3]); // pacchetto incompleto: ignorato
m.push([NaN, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

console.log('Test delle misure passati.');
