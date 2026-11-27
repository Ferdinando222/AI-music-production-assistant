'use strict';
// Motore "Chiave API": chiama direttamente l'API di Anthropic con fetch (Node 22),
// senza librerie esterne, cosi' il dispositivo non ha bisogno di npm install.

const { costUsd: costUsdFor } = require('./pricing');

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

const MAX_STEPS = 8; // passaggi massimi con gli strumenti per ogni messaggio

// Legge la risposta in streaming e ricostruisce i blocchi del messaggio (testo, thinking,
// tool_use) cosi' come li ha mandati l'API: vanno rimandati identici nel turno successivo.
async function readMessage(body, onText) {
  const blocks = [];
  const usage = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
  let stopReason = null;
  const mergeUsage = (u) => {
    if (!u) return;
    for (const k of Object.keys(usage)) if (typeof u[k] === 'number') usage[k] = Math.max(usage[k], u[k]);
  };
  for await (const ev of readSse(body)) {
    const d = ev.data;
    if (ev.event === 'message_start') mergeUsage(d.message && d.message.usage);
    else if (ev.event === 'content_block_start') {
      const b = { ...d.content_block };
      if (b.type === 'tool_use') b._json = '';
      blocks[d.index] = b;
    } else if (ev.event === 'content_block_delta' && d.delta) {
      let b = blocks[d.index];
      if (!b) b = blocks[d.index] = d.delta.type === 'text_delta' ? { type: 'text', text: '' } : { type: 'unknown' };
      switch (d.delta.type) {
        case 'text_delta':
          b.text = (b.text || '') + d.delta.text;
          onText(d.delta.text);
          break;
        case 'input_json_delta':
          b._json = (b._json || '') + d.delta.partial_json;
          break;
        case 'thinking_delta':
          b.thinking = (b.thinking || '') + d.delta.thinking;
          break;
        case 'signature_delta':
          b.signature = (b.signature || '') + d.delta.signature;
          break;
        default:
          break;
      }
    } else if (ev.event === 'content_block_stop') {
      const b = blocks[d.index];
      if (b && b.type === 'tool_use') {
        try {
          b.input = b._json ? JSON.parse(b._json) : (b.input || {});
        } catch (_) {
          b.input = {};
        }
        delete b._json;
      }
    } else if (ev.event === 'message_delta') {
      mergeUsage(d.usage);
      if (d.delta && d.delta.stop_reason) stopReason = d.delta.stop_reason;
    } else if (ev.event === 'error') {
      throw new Error((d.error && d.error.message) || "Errore dall'API durante la risposta");
    }
  }
  return { blocks: blocks.filter((b) => b && b.type !== 'unknown'), usage, stopReason };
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

  // Invia un messaggio; se Claude chiede degli strumenti li esegue (runTool) e continua.
  async send({ text, model, system, apiKey, maxTokens, tools, runTool, onDelta, onTool }) {
    if (!apiKey) throw new Error('Manca la chiave API. Inseriscila nelle impostazioni.');
    this.controller = new AbortController();
    const turn = [{ role: 'user', content: text }];
    let fullText = '';
    let stopped = false;
    let stopReason = null;
    let costUsd = 0;
    let costKnown = true;
    const usage = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };

    try {
      for (let step = 0; step < MAX_STEPS; step++) {
        const body = {
          model,
          max_tokens: maxTokens || 8192,
          system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
          messages: [...this.history, ...turn],
          stream: true,
        };
        if (tools && tools.length) body.tools = tools;

        let res;
        try {
          res = await fetch(`${API_BASE}/messages`, {
            method: 'POST',
            headers: headers(apiKey),
            body: JSON.stringify(body),
            signal: this.controller.signal,
          });
        } catch (e) {
          if (e.name === 'AbortError') throw e;
          throw new Error(`Impossibile raggiungere l'API di Anthropic: ${e.message}`);
        }
        if (!res.ok) throw await apiError(res);

        let startedText = false;
        const r = await readMessage(res.body, (t) => {
          if (!startedText && fullText && !fullText.endsWith('\n')) {
            fullText += '\n\n';
            onDelta('\n\n');
          }
          startedText = true;
          fullText += t;
          onDelta(t);
        });
        for (const k of Object.keys(usage)) usage[k] += r.usage[k] || 0;
        const stepCost = costUsdFor(model, r.usage);
        if (stepCost == null) costKnown = false;
        else costUsd += stepCost;
        stopReason = r.stopReason;
        turn.push({ role: 'assistant', content: r.blocks.length ? r.blocks : [{ type: 'text', text: '(risposta vuota)' }] });

        if (r.stopReason !== 'tool_use' || !runTool) break;
        const results = [];
        for (const b of r.blocks.filter((x) => x.type === 'tool_use')) {
          if (onTool) onTool(b.name, b.input);
          const out = await runTool(b.name, b.input);
          results.push({ type: 'tool_result', tool_use_id: b.id, content: out.text, ...(out.isError ? { is_error: true } : {}) });
        }
        turn.push({ role: 'user', content: results });
        if (step === MAX_STEPS - 1) {
          turn.push({ role: 'assistant', content: [{ type: 'text', text: '(limite di passaggi raggiunto)' }] });
        }
      }
    } catch (e) {
      this.controller = null;
      if (e.name !== 'AbortError') throw e;
      stopped = true;
      // Turno interrotto: in cronologia resta solo il testo, senza blocchi incompleti.
      this.history.push({ role: 'user', content: text });
      this.history.push({ role: 'assistant', content: fullText || '(risposta interrotta)' });
      return { text: fullText, stopped, usage, costUsd: costKnown ? round(costUsd) : null };
    }
    this.controller = null;
    this.history.push(...turn);
    return { text: fullText, stopped, stopReason, usage, costUsd: costKnown ? round(costUsd) : null };
  }
}

function round(v) {
  return Math.round(v * 1e6) / 1e6;
}

module.exports = { ApiEngine, listModels, readSse, readMessage };
