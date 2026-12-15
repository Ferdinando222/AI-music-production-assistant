'use strict';
// Ponte con Live: parla con lo script AbletonMCP (Control Surface in Live) sulla porta 9877.
// Protocollo: si invia un oggetto JSON {type, params}; la risposta e' un oggetto JSON
// {status: "success"|"error", result | message}, senza separatori. Una richiesta alla volta.

const net = require('net');

const DEFAULT_PORT = Number(process.env.PA_LIVE_PORT) || 9877;

const NOT_CONNECTED =
  "Live is not responding. In Live, open Preferences → Link, Tempo & MIDI and choose AbletonMCP as the Control Surface (set Input and Output to None).";

class LiveBridge {
  constructor({ host = '127.0.0.1', port = DEFAULT_PORT, timeoutMs = 15000 } = {}) {
    this.host = host;
    this.port = port;
    this.timeoutMs = timeoutMs;
    this.socket = null;
    this.queue = Promise.resolve();
  }

  // Le richieste passano in fila: la risposta non ha separatori, quindi una alla volta.
  command(type, params = {}) {
    const run = () => this._send(type, params);
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => {});
    return p;
  }

  close() {
    if (this.socket) this.socket.destroy();
    this.socket = null;
  }

  _connect() {
    if (this.socket && !this.socket.destroyed) return Promise.resolve(this.socket);
    return new Promise((resolve, reject) => {
      const s = net.createConnection({ host: this.host, port: this.port });
      const onError = (e) => {
        s.destroy();
        reject(e.code === 'ECONNREFUSED' ? new Error(NOT_CONNECTED) : new Error(`Connection to Live failed: ${e.message}`));
      };
      s.once('error', onError);
      s.once('connect', () => {
        s.removeListener('error', onError);
        s.on('error', () => {});
        s.on('close', () => { if (this.socket === s) this.socket = null; });
        this.socket = s;
        resolve(s);
      });
    });
  }

  async _send(type, params) {
    const s = await this._connect();
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      let done = false;
      const finish = (err, val) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        s.removeListener('data', onData);
        s.removeListener('close', onClose);
        if (err) reject(err);
        else resolve(val);
      };
      const onData = (c) => {
        chunks.push(c);
        size += c.length;
        // Prova a leggere solo quando l'ultimo byte utile chiude un oggetto JSON.
        let last = c.length - 1;
        while (last >= 0 && (c[last] === 0x20 || c[last] === 0x0a || c[last] === 0x0d)) last--;
        if (last < 0 || c[last] !== 0x7d) return;
        let msg;
        try {
          msg = JSON.parse(Buffer.concat(chunks, size).toString('utf8'));
        } catch (_) {
          return; // risposta non ancora completa
        }
        if (msg.status === 'error') finish(new Error(msg.message || 'Error from Live'));
        else finish(null, msg.result);
      };
      const onClose = () => finish(new Error('Live closed the connection'));
      const timer = setTimeout(() => {
        s.destroy();
        finish(new Error('Live did not respond in time'));
      }, this.timeoutMs);
      s.on('data', onData);
      s.once('close', onClose);
      s.write(JSON.stringify({ type, params }));
    });
  }
}

module.exports = { LiveBridge, NOT_CONNECTED };
