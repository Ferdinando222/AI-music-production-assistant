'use strict';
// Motore "Chiave API": chiama direttamente l'API di Anthropic con fetch (Node 22),
// senza librerie esterne, cosi' il dispositivo non ha bisogno di npm install.

const { costUsd } = require('./pricing');

const API_BASE = process.env.PA_API_BASE || 'https://api.anthropic.com/v1';
const API_VERSION = '2023-06-01';

function headers(apiKey) {
  return {
    'x-api-key': apiKey,
    'anthropic-version': API_VERSION,
    'content-type': 'application/json',
  };
}

async function apiError(res) {
  let msg = `Errore ${res.status}`;
  try {
    const j = await res.json();
    if (j && j.error && j.error.message) msg = j.error.message;
  } catch (_) { /* corpo non JSON */ }
  if (res.status === 401) return new Error('Chiave API non valida. Controllala nelle impostazioni.');
  if (res.status === 403) return new Error(`Accesso negato dall'API: ${msg}`);
  if (res.status === 404) return new Error(`Modello non trovato o non disponibile: ${msg}`);
  if (res.status === 429) return new Error('Troppe richieste o limite di spesa raggiunto. Riprova tra poco.');
  if (res.status === 529) return new Error("L'API e' sovraccarica. Riprova tra poco.");
  return new Error(msg);
}

async function* readSse(body) {
  const decoder = new TextDecoder();
  let buf = '';
  for await (const chunk of body) {
    buf += decoder.decode(chunk, { stream: true }).replace(/\r\n/g, '\n');
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const raw = buf.slice(0, i);
      buf = buf.slice(i + 2);
      let event = 'message';
      let data = '';
      for (const line of raw.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (!data) continue;
      try {
        yield { event, data: JSON.parse(data) };
      } catch (_) { /* evento non JSON: ignorato */ }
    }
  }
}

let modelCache = { key: '', at: 0, list: [] };

async function listModels(apiKey) {
  if (!apiKey) throw new Error('Manca la chiave API. Inseriscila nelle impostazioni.');
  if (modelCache.key === apiKey && Date.now() - modelCache.at < 10 * 60 * 1000) return modelCache.list;
  const res = await fetch(`${API_BASE}/models?limit=100`, { headers: headers(apiKey) });
  if (!res.ok) throw await apiError(res);
  const j = await res.json();
  const list = (j.data || []).map((m) => ({ id: m.id, label: m.display_name || m.id }));
  modelCache = { key: apiKey, at: Date.now(), list };
  return list;
}

class ApiEngine {
  constructor() {
    this.history = [];
    this.controller = null;
  }

  reset() {
    this.history = [];
  }

  stop() {
    if (this.controller) this.controller.abort();
  }

  // Invia un messaggio e chiama onDelta(testo) mentre arriva la risposta.
  async send({ text, model, system, apiKey, maxTokens, onDelta }) {
    if (!apiKey) throw new Error('Manca la chiave API. Inseriscila nelle impostazioni.');
    this.controller = new AbortController();
    const messages = [...this.history, { role: 'user', content: text }];
    const body = {
      model,
      max_tokens: maxTokens || 8192,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages,
      stream: true,
    };
    let res;
    try {
      res = await fetch(`${API_BASE}/messages`, {
        method: 'POST',
        headers: headers(apiKey),
        body: JSON.stringify(body),
        signal: this.controller.signal,
      });
    } catch (e) {
      this.controller = null;
      if (e.name === 'AbortError') return { text: '', stopped: true };
      throw new Error(`Impossibile raggiungere l'API di Anthropic: ${e.message}`);
    }
    if (!res.ok) {
      this.controller = null;
      throw await apiError(res);
    }

    let out = '';
    let stopped = false;
    let stopReason = null;
    const usage = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
    const mergeUsage = (u) => {
      if (!u) return;
      for (const k of Object.keys(usage)) {
        if (typeof u[k] === 'number') usage[k] = Math.max(usage[k], u[k]);
      }
    };

    try {
      for await (const ev of readSse(res.body)) {
        const d = ev.data;
        if (ev.event === 'message_start') mergeUsage(d.message && d.message.usage);
        else if (ev.event === 'content_block_delta' && d.delta && d.delta.type === 'text_delta') {
          out += d.delta.text;
          onDelta(d.delta.text);
        } else if (ev.event === 'message_delta') {
          mergeUsage(d.usage);
          if (d.delta && d.delta.stop_reason) stopReason = d.delta.stop_reason;
        } else if (ev.event === 'error') {
          throw new Error((d.error && d.error.message) || "Errore dall'API durante la risposta");
        }
      }
    } catch (e) {
      if (e.name !== 'AbortError') {
        this.controller = null;
        throw e;
      }
      stopped = true;
    }
    this.controller = null;

    // La cronologia tiene anche le risposte interrotte, cosi' i turni restano alternati.
    this.history.push({ role: 'user', content: text });
    this.history.push({ role: 'assistant', content: out || '(risposta interrotta)' });

    return { text: out, stopped, stopReason, usage, costUsd: costUsd(model, usage) };
  }
}

module.exports = { ApiEngine, listModels, readSse };
