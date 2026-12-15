'use strict';
// Simula quello che fa il dispositivo in Max sul segnale del Master: K-weighting con biquad~,
// quadrato e medie su blocchi da 100 ms, picchi, prodotti L/R. Produce i pacchetti "meter".

const { kWeighting } = require('../device/lib/loudness');

// biquad~ di Max: y = a0 x + a1 x1 + a2 x2 - b1 y1 - b2 y2, con lista [b0, b1, b2, a1, a2].
function biquad(c) {
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x) => {
    const y = c[0] * x + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

// Genera i pacchetti da 100 ms come farebbe il dispositivo per un segnale (L, R).
// segments: [{ seconds, ampL, ampR, freq, phaseR }]
function simulate(fs, segments) {
  const k = kWeighting(fs);
  const fL = [biquad(k.stage1), biquad(k.stage2)];
  const fR = [biquad(k.stage1), biquad(k.stage2)];
  const per = Math.round(fs * 0.1);
  const blocks = [];
  let n = 0;
  for (const seg of segments) {
    const total = Math.round(seg.seconds * fs);
    for (let s = 0; s < total; s += per) {
      let msL = 0;
      let msR = 0;
      let pL = 0;
      let pR = 0;
      let LL = 0;
      let RR = 0;
      let LR = 0;
      for (let j = 0; j < per; j++, n++) {
        const ph = (2 * Math.PI * (seg.freq || 997) * n) / fs;
        const l = seg.ampL * Math.sin(ph);
        const r = seg.ampR * Math.sin(ph + (seg.phaseR || 0));
        const kl = fL[1](fL[0](l));
        const kr = fR[1](fR[0](r));
        msL += kl * kl;
        msR += kr * kr;
        pL = Math.max(pL, Math.abs(l));
        pR = Math.max(pR, Math.abs(r));
        LL += l * l;
        RR += r * r;
        LR += l * r;
      }
      blocks.push({ msL: msL / per, msR: msR / per, peakL: pL, peakR: pR, LL: LL / per, RR: RR / per, LR: LR / per, bands: new Array(10).fill(0.1) });
    }
  }
  return blocks;
}

const dbfs = (d) => 10 ** (d / 20);

// Pacchetto come lo manda Max: [msL, msR, peakL, peakR, LL, RR, LR, b0..b9]
const toPacket = (b) => [b.msL, b.msR, b.peakL, b.peakR, b.LL, b.RR, b.LR, ...b.bands];

module.exports = { simulate, dbfs, toPacket };
