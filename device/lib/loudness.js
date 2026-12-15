'use strict';
// Misure del mix secondo ITU-R BS.1770 / EBU R128.
// Dentro Max il segnale del Master passa nel filtro K-weighting (due biquad~), viene elevato al
// quadrato e mediato su blocchi da 100 ms. Ogni 100 ms Max manda qui un pacchetto di valori:
//   msL msR       media dei quadrati K-pesati (L, R) sull'ultimo blocco
//   peakL peakR   picco assoluto dei campioni dall'ultimo pacchetto
//   LL RR LR      medie di L*L, R*R, L*R (non pesate) per correlazione e larghezza stereo
//   b0..b9        valore RMS di 10 bande d'ottava (31,25 Hz ... 16 kHz) sul segnale mono
// Qui si calcolano loudness momentary (400 ms), short-term (3 s), integrato con gating, LRA,
// picchi, correlazione, larghezza e bilanciamento per bande.

const BAND_HZ = [31.25, 62.5, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const BLOCK_MS = 100;
const MAX_CAPTURE_BLOCKS = 10 * 60 * (1000 / BLOCK_MS); // 10 minuti

// Coefficienti del filtro K-weighting per qualsiasi frequenza di campionamento
// (stessa derivazione di libebur128). Restituisce [b0, b1, b2, a1, a2] per ciascuno stadio:
// in Max vanno al biquad~ come lista "a0 a1 a2 b1 b2" = [b0, b1, b2, a1, a2].
function kWeighting(fs) {
  let f0 = 1681.974450955533;
  const G = 3.999843853973347;
  let Q = 0.7071752369554196;
  let K = Math.tan((Math.PI * f0) / fs);
  const Vh = 10 ** (G / 20);
  const Vb = Vh ** 0.4996667741545416;
  let a0 = 1 + K / Q + K * K;
  const stage1 = [
    (Vh + (Vb * K) / Q + K * K) / a0,
    (2 * (K * K - Vh)) / a0,
    (Vh - (Vb * K) / Q + K * K) / a0,
    (2 * (K * K - 1)) / a0,
    (1 - K / Q + K * K) / a0,
  ];
  f0 = 38.13547087602444;
  Q = 0.5003270373238773;
  K = Math.tan((Math.PI * f0) / fs);
  a0 = 1 + K / Q + K * K;
  const stage2 = [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  return { stage1, stage2 };
}

function lufs(meanSquareSum) {
  return meanSquareSum > 0 ? -0.691 + 10 * Math.log10(meanSquareSum) : -Infinity;
}

function db(x) {
  return x > 0 ? 20 * Math.log10(x) : -Infinity;
}

function mean(arr, from, to) {
  let s = 0;
  for (let i = from; i < to; i++) s += arr[i];
  return s / (to - from);
}

function percentile(sorted, p) {
  if (!sorted.length) return NaN;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

// Analisi completa di una sequenza di blocchi da 100 ms.
function analyze(blocks) {
  const n = blocks.length;
  const z = blocks.map((b) => b.msL + b.msR); // canali L e R con peso 1
  const result = { seconds: (n * BLOCK_MS) / 1000 };
  if (n < 4) return { ...result, tooShort: true };

  // Blocchi di gating da 400 ms con sovrapposizione del 75% (passo 100 ms).
  const gate = [];
  for (let i = 3; i < n; i++) gate.push(mean(z, i - 3, i + 1));
  const absGated = gate.filter((v) => lufs(v) > -70);
  if (absGated.length) {
    const rel = lufs(absGated.reduce((a, b) => a + b, 0) / absGated.length) - 10;
    const relGated = absGated.filter((v) => lufs(v) > rel);
    result.integrated = lufs(relGated.reduce((a, b) => a + b, 0) / relGated.length);
  } else {
    result.integrated = -Infinity;
  }
  result.momentaryMax = Math.max(...gate.map(lufs));

  // Short-term (3 s) ogni 100 ms, e loudness range secondo EBU Tech 3342.
  const st = [];
  for (let i = 29; i < n; i++) st.push(mean(z, i - 29, i + 1));
  if (st.length) {
    result.shortTermMax = Math.max(...st.map(lufs));
    const stAbs = st.filter((v) => lufs(v) > -70);
    if (stAbs.length) {
      const relSt = lufs(stAbs.reduce((a, b) => a + b, 0) / stAbs.length) - 20;
      const vals = stAbs.map(lufs).filter((l) => l > relSt).sort((a, b) => a - b);
      result.lra = percentile(vals, 0.95) - percentile(vals, 0.1);
    }
  }

  // Picchi (sample peak: il true peak puo' essere fino a circa 0,5 dB piu' alto).
  const peakL = Math.max(...blocks.map((b) => b.peakL));
  const peakR = Math.max(...blocks.map((b) => b.peakR));
  result.peakL = db(peakL);
  result.peakR = db(peakR);
  result.peak = db(Math.max(peakL, peakR));
  result.clippedBlocks = blocks.filter((b) => b.peakL >= 1 || b.peakR >= 1).length;
  result.plr = result.peak - result.integrated;

  // Correlazione e rapporto Side/Mid sull'intera cattura (solo i blocchi con segnale).
  let LL = 0;
  let RR = 0;
  let LR = 0;
  for (const b of blocks) {
    if (b.LL + b.RR < 1e-10) continue;
    LL += b.LL;
    RR += b.RR;
    LR += b.LR;
  }
  if (LL > 0 && RR > 0) {
    result.correlation = LR / Math.sqrt(LL * RR);
    const mid = (LL + RR + 2 * LR) / 4;
    const side = (LL + RR - 2 * LR) / 4;
    if (mid > 1e-20 && side > 1e-20) result.sideToMidDb = 10 * Math.log10(side / mid);
    else result.sideToMidDb = side > 1e-20 ? Infinity : -Infinity; // tutto Side (controfase) o tutto Mid (mono)
    result.balanceDb = 10 * Math.log10(LL / RR); // > 0 = sinistra piu' forte
  }
  // Correlazione minima su finestre da 1 s, per trovare punti fuori fase.
  let minCorr = 1;
  for (let i = 9; i < n; i += 5) {
    let ll = 0;
    let rr = 0;
    let lr = 0;
    for (let k = i - 9; k <= i; k++) {
      ll += blocks[k].LL;
      rr += blocks[k].RR;
      lr += blocks[k].LR;
    }
    if (ll > 1e-8 && rr > 1e-8) minCorr = Math.min(minCorr, lr / Math.sqrt(ll * rr));
  }
  if (result.correlation != null) result.correlationMin = minCorr;

  // Bilanciamento per bande d'ottava: dB rispetto alla media delle bande.
  // Con banda a Q costante, un rumore rosa risulta piatto.
  const energy = BAND_HZ.map((_, k) => blocks.reduce((s, b) => s + (b.bands[k] || 0) ** 2, 0) / n);
  const bandDb = energy.map((e) => (e > 0 ? 10 * Math.log10(e) : -Infinity));
  const finite = bandDb.filter(Number.isFinite);
  const avg = finite.length ? finite.reduce((a, b) => a + b, 0) / finite.length : 0;
  result.bands = BAND_HZ.map((hz, k) => ({ hz, db: bandDb[k] - avg }));
  return result;
}

class MixMeter {
  constructor() {
    this.recent = []; // ultimi 3 s, per i valori in tempo reale
    this.lastAt = 0;
    this.peakHold = 0;
    this.capture = null;
    this.results = { mix: null, reference: null };
  }

  // valori: [msL, msR, peakL, peakR, LL, RR, LR, b0..b9]
  push(values) {
    const v = values.map(Number);
    if (v.length < 17 || v.some((x) => !Number.isFinite(x))) return;
    const block = { msL: v[0], msR: v[1], peakL: Math.abs(v[2]), peakR: Math.abs(v[3]), LL: v[4], RR: v[5], LR: v[6], bands: v.slice(7, 17) };
    this.lastAt = Date.now();
    this.recent.push(block);
    if (this.recent.length > 30) this.recent.shift();
    this.peakHold = Math.max(this.peakHold * 0.97, block.peakL, block.peakR);
    if (this.capture) {
      this.capture.blocks.push(block);
      if (this.capture.blocks.length >= MAX_CAPTURE_BLOCKS) this.stop();
    }
  }

  get available() {
    return Date.now() - this.lastAt < 2000;
  }

  live() {
    const r = this.recent;
    if (!r.length || !this.available) return null;
    const z = r.map((b) => b.msL + b.msR);
    const last = r[r.length - 1];
    const ll = r.slice(-10).reduce((s, b) => s + b.LL, 0);
    const rr = r.slice(-10).reduce((s, b) => s + b.RR, 0);
    const lr = r.slice(-10).reduce((s, b) => s + b.LR, 0);
    return {
      momentary: r.length >= 4 ? lufs(mean(z, z.length - 4, z.length)) : null,
      shortTerm: r.length >= 30 ? lufs(mean(z, 0, z.length)) : null,
      peak: db(Math.max(last.peakL, last.peakR)),
      peakHold: db(this.peakHold),
      correlation: ll > 1e-8 && rr > 1e-8 ? lr / Math.sqrt(ll * rr) : null,
    };
  }

  start(label) {
    if (label !== 'mix' && label !== 'reference') throw new Error('Tipo di misura non valido');
    this.capture = { label, blocks: [], startedAt: Date.now() };
  }

  stop() {
    const c = this.capture;
    if (!c) return null;
    this.capture = null;
    const r = { label: c.label, at: new Date().toISOString(), ...analyze(c.blocks) };
    if (!r.tooShort) this.results[c.label] = r;
    if (this.onResult) this.onResult(r);
    return r;
  }

  status() {
    return {
      available: this.available,
      live: this.live(),
      capture: this.capture ? { label: this.capture.label, seconds: (this.capture.blocks.length * BLOCK_MS) / 1000 } : null,
      results: this.results,
    };
  }
}

function fmt(v, digits = 1, unit = '') {
  if (v == null || Number.isNaN(v)) return 'n.d.';
  if (v === -Infinity) return `-inf${unit ? ` ${unit}` : ''}`;
  if (v === Infinity) return `+inf${unit ? ` ${unit}` : ''}`;
  return `${v.toFixed(digits)}${unit ? ` ${unit}` : ''}`;
}

function describe(r) {
  if (!r) return '';
  if (r.tooShort) return `Measurement too short (${r.seconds} s).`;
  const lines = [
    `Measured duration: ${fmt(r.seconds, 1, 's')}`,
    `Integrated loudness: ${fmt(r.integrated, 1, 'LUFS')}`,
    `Maximum short-term: ${fmt(r.shortTermMax, 1, 'LUFS')} · Maximum momentary: ${fmt(r.momentaryMax, 1, 'LUFS')}`,
    `Loudness range (LRA): ${fmt(r.lra, 1, 'LU')}`,
    `Peak (sample peak): ${fmt(r.peak, 1, 'dBFS')} (L ${fmt(r.peakL, 1)}, R ${fmt(r.peakR, 1)})${r.clippedBlocks ? ` · 100 ms blocks with samples at or above 0 dBFS: ${r.clippedBlocks}` : ''}`,
    `Peak-to-loudness ratio (PLR): ${fmt(r.plr, 1, 'dB')}`,
  ];
  if (r.correlation != null) {
    lines.push(`Average stereo correlation: ${fmt(r.correlation, 2)} (1-second minimum: ${fmt(r.correlationMin, 2)}) · Side relative to Mid: ${fmt(r.sideToMidDb, 1, 'dB')} · L/R balance: ${fmt(r.balanceDb, 1, 'dB')} (positive = left stronger)`);
  }
  if (r.bands) {
    lines.push(`Octave bands, dB relative to the average (pink noise = flat): ${r.bands.map((b) => `${b.hz >= 1000 ? `${b.hz / 1000}k` : Math.round(b.hz)} ${b.db > 0 ? '+' : ''}${fmt(b.db, 1)}`).join(' · ')}`);
  }
  return lines.join('\n');
}

function oneLine(r) {
  if (!r || r.tooShort) return '';
  return `${fmt(r.seconds, 0, 's')}, integrated ${fmt(r.integrated, 1, 'LUFS')}, short-term max ${fmt(r.shortTermMax, 1, 'LUFS')}, peak ${fmt(r.peak, 1, 'dBFS')}, LRA ${fmt(r.lra, 1, 'LU')}, correlation ${fmt(r.correlation, 2)}`;
}

module.exports = { kWeighting, analyze, MixMeter, describe, oneLine, lufs, BAND_HZ, BLOCK_MS };
