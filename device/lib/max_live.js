'use strict';
// Lato Node del ponte nativo con Live (device/pa_live.js dentro Max): manda le richieste
// al v8 tramite Max e aspetta la risposta con lo stesso numero.

class MaxLive {
  constructor() {
    this.sendFn = null;
    this.pending = new Map();
    this.seq = 0;
  }

  attach(sendFn) {
    this.sendFn = sendFn;
  }

  get available() {
    return Boolean(this.sendFn);
  }

  request(cmd, args = {}, timeoutMs = 8000) {
    if (!this.sendFn) {
      return Promise.reject(new Error('The mixer can be read and adjusted only with the device loaded in Live.'));
    }
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('The device in Live did not respond in time.'));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.sendFn(id, cmd, JSON.stringify(args));
    });
  }

  receive(id, ...parts) {
    const key = Number(id);
    const p = this.pending.get(key);
    if (!p) return;
    this.pending.delete(key);
    clearTimeout(p.timer);
    let msg;
    try {
      msg = JSON.parse(parts.join(' '));
    } catch (_) {
      p.reject(new Error('Invalid response from the device'));
      return;
    }
    if (msg.error) p.reject(new Error(msg.error));
    else p.resolve(msg.result);
  }
}

function panText(p) {
  return p.text || String(p.value);
}

function formatMixer(m) {
  const line = (label, s) => {
    const sends = (s.sends || []).map((x) => `${x.to} ${x.text}`).join(', ');
    const flags = [s.mute && 'muted', s.solo && 'solo'].filter(Boolean).join(', ');
    return `${label}: volume ${s.volume.text}, pan ${panText(s.pan)}${sends ? `, sends: ${sends}` : ''}${flags ? ` · ${flags}` : ''}`;
  };
  const out = ['Mixer, values as shown in Live (tracks have indexes starting at 0):'];
  m.tracks.forEach((t, i) => out.push(line(`${i}. "${t.name}"`, t)));
  if (m.returns.length) {
    out.push('Return tracks:');
    m.returns.forEach((t) => out.push(line(`"${t.name}"`, t)));
  }
  out.push(line('Master', m.master));
  return out.join('\n');
}

module.exports = { MaxLive, formatMixer };
