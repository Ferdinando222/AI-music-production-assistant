'use strict';
// Finto Max per i test: esegue il vero device/pa_live.js (il codice del v8) con una finta
// Live API costruita sullo stato del finto Live, e lo collega a MaxLive come farebbe il patch.

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { display, range, quantized } = require('./param_display');

// Fader del volume simile a quello di Live: 0,85 = 0 dB, 1 = +6 dB, 0 = -inf.
function volumeText(v) {
  if (v <= 0) return '-inf dB';
  const d = v >= 0.85 ? ((v - 0.85) / 0.15) * 6 : 40 * Math.log10(v / 0.85);
  return `${d.toFixed(1)} dB`;
}

function sendText(v) {
  return v <= 0 ? '-inf dB' : `${(40 * Math.log10(v)).toFixed(1)} dB`;
}

function panText(v) {
  const n = Math.round(Math.abs(v) * 50);
  return n === 0 ? 'C' : `${n}${v < 0 ? 'L' : 'R'}`;
}

function makeLiveAPI(st) {
  function resolve(p) {
    const w = String(p).trim().split(/\s+/);
    if (w[0] !== 'live_set') return null;
    if (w.length === 1) return { kind: 'set' };
    let node;
    let owner;
    let i;
    if (w[1] === 'tracks') { node = st.tracks[Number(w[2])]; owner = 'track'; i = 3; }
    else if (w[1] === 'return_tracks') { node = st.returns[Number(w[2])]; owner = 'return'; i = 3; }
    else if (w[1] === 'master_track') { node = st.master; owner = 'master'; i = 2; }
    if (!node) return null;
    if (i === w.length) return { kind: owner, node };
    if (w[i] === 'devices') {
      const dev = (node.devices || [])[Number(w[i + 1])];
      if (!dev) return null;
      if (i + 2 === w.length) return { kind: 'device', node: dev };
      if (w[i + 2] !== 'parameters') return null;
      const prm = (dev.params || [])[Number(w[i + 3])];
      return prm ? { kind: 'param', ptype: 'device', node: prm, key: 'value' } : null;
    }
    if (w[i] !== 'mixer_device') return null;
    if (i + 1 === w.length) return { kind: 'mixer', node, owner };
    if (w[i + 1] === 'volume') return { kind: 'param', ptype: 'volume', node, key: 'volume' };
    if (w[i + 1] === 'panning') return { kind: 'param', ptype: 'pan', node, key: 'panning' };
    if (w[i + 1] === 'sends') {
      const s = (node.sends || [])[Number(w[i + 2])];
      return s ? { kind: 'param', ptype: 'send', node: s, key: 'value' } : null;
    }
    return null;
  }

  return class FakeLiveAPI {
    constructor(p) {
      this.path = p;
      this.t = resolve(p);
      this.id = this.t ? '1' : '0';
    }

    get(prop) {
      const t = this.t;
      if (t.kind === 'param' && t.ptype === 'device') {
        if (prop === 'value') return [t.node.value];
        if (prop === 'min') return [range(t.node).min];
        if (prop === 'max') return [range(t.node).max];
        if (prop === 'is_quantized') return [quantized(t.node) ? 1 : 0];
        if (prop === 'name') return [t.node.name];
      }
      if (t.kind === 'param') {
        if (prop === 'value') return [t.node[t.key]];
        if (prop === 'min') return [t.ptype === 'pan' ? -1 : 0];
        if (prop === 'max') return [1];
        if (prop === 'is_quantized') return [0];
      }
      if (prop === 'name') return [t.node.name];
      if (prop === 'mute') return [t.node.mute ? 1 : 0];
      if (prop === 'solo') return [t.node.solo ? 1 : 0];
      throw new Error(`proprieta' non simulata: ${prop}`);
    }

    set(prop, v) {
      const t = this.t;
      if (t.kind === 'param' && prop === 'value') t.node[t.key] = Number(v);
      else if (prop === 'mute') t.node.mute = Boolean(Number(v));
      else throw new Error(`set non simulato: ${prop}`);
    }

    call(fn, v) {
      if (fn !== 'str_for_value') throw new Error(`funzione non simulata: ${fn}`);
      const p = this.t.ptype;
      if (p === 'device') return [display(this.t.node, Number(v))];
      return [p === 'volume' ? volumeText(v) : p === 'send' ? sendText(v) : panText(v)];
    }

    getcount(prop) {
      const t = this.t;
      if (t.kind === 'set' && prop === 'tracks') return st.tracks.length;
      if (t.kind === 'set' && prop === 'return_tracks') return st.returns.length;
      if (t.kind === 'mixer' && prop === 'sends') return t.owner === 'master' ? 0 : (t.node.sends || []).length;
      if (t.kind === 'device' && prop === 'parameters') return (t.node.params || []).length;
      throw new Error(`getcount non simulato: ${prop}`);
    }
  };
}

function attachFakeMax(st, maxLive) {
  const ctx = {
    LiveAPI: makeLiveAPI(st),
    outlet: (i, sel, id, json) => {
      if (sel === 'live_result') setImmediate(() => maxLive.receive(id, json));
    },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'device', 'pa_live.js'), 'utf8'), ctx, { filename: 'pa_live.js' });
  maxLive.attach((id, cmd, json) => setImmediate(() => ctx.req(id, cmd, json)));
  return ctx;
}

module.exports = { attachFakeMax, volumeText };
