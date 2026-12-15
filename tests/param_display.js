'use strict';
// Come i parametri dei finti dispositivi mostrano il loro valore, simile a Live:
// frequenze in Hz/kHz con scala esponenziale, tempi in ms/s, percentuali, dB, scelte.

function display(param, v) {
  switch (param.kind) {
    case 'onoff':
      return v >= 0.5 ? 'On' : 'Off';
    case 'enum':
      return param.items[Math.max(0, Math.min(param.items.length - 1, Math.round(v)))];
    case 'freq': {
      const f = 20 * 1000 ** v; // da 20 Hz a 20 kHz
      return f >= 1000 ? `${(f / 1000).toFixed(2)} kHz` : `${Math.round(f)} Hz`;
    }
    case 'percent':
      return `${Math.round(v * 100)} %`;
    case 'time': {
      const ms = 0.1 * 200000 ** v; // da 0,1 ms a 20 s
      if (ms < 10) return `${ms.toFixed(2)} ms`;
      if (ms < 100) return `${ms.toFixed(1)} ms`;
      if (ms < 1000) return `${Math.round(ms)} ms`;
      return `${(ms / 1000).toFixed(2)} s`;
    }
    case 'db':
      return `${(-30 + 36 * v).toFixed(1)} dB`;
    default:
      return String(Number(v.toFixed(3)));
  }
}

function range(param) {
  if (param.kind === 'enum') return { min: 0, max: param.items.length - 1 };
  return { min: param.min != null ? param.min : 0, max: param.max != null ? param.max : 1 };
}

const quantized = (param) => param.kind === 'enum' || param.kind === 'onoff';

module.exports = { display, range, quantized };
