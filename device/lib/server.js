'use strict';
// Piccolo server locale (solo 127.0.0.1) che serve l'interfaccia caricata da jweb in Live
// e fa da ponte verso i due motori. Ogni avvio genera un token: le richieste senza token,
// o con un Host diverso, vengono rifiutate, cosi' nessun sito web puo' usare il plugin.

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');

const config = require('./config');
const { MODES, SYSTEM_PROMPT, withMode } = require('./prompts');
const { ApiEngine, listModels } = require('./engine_api');
const { SubscriptionEngine, SUBSCRIPTION_MODELS, findClaude } = require('./engine_subscription');

const VERSION = '0.1.0';

const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};

function readJson(req, limit = 1e6) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('Richiesta troppo grande'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch (e) {
        reject(new Error('JSON non valido'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function createServer({ uiDir, log = () => {}, onStatus = () => {}, port = 0 }) {
  const token = crypto.randomBytes(16).toString('hex');
  let cfg = config.load();

  const systemPromptFile = path.join(config.configDir(), 'system-prompt.txt');
  fs.mkdirSync(config.configDir(), { recursive: true });
  fs.writeFileSync(systemPromptFile, SYSTEM_PROMPT, 'utf8');

  const engines = {
    api: new ApiEngine(),
    subscription: new SubscriptionEngine({ workspaceDir: config.workspaceDir(), systemPromptFile }),
  };
  let busy = false;
  let sessionCostUsd = 0;
  let boundPort = 0;

  function publicState() {
    return {
      version: VERSION,
      engine: cfg.engine,
      models: cfg.models,
      mode: cfg.mode,
      modes: MODES,
      hasApiKey: Boolean(config.apiKey(cfg)),
      apiKeyFromEnv: Boolean(!cfg.apiKey && process.env.ANTHROPIC_API_KEY),
      claudePath: cfg.claudePath,
      claudeDetected: findClaude(cfg.claudePath),
      busy,
      sessionCostUsd,
    };
  }

  function statusLine() {
    const engine = cfg.engine === 'api' ? 'Chiave API' : 'Abbonamento';
    return `Pronto · ${engine} · ${cfg.models[cfg.engine]}`;
  }

  async function handleChat(req, res) {
    const body = await readJson(req);
    const text = String(body.text || '').trim();
    if (!text) return sendJson(res, 400, { error: 'Messaggio vuoto' });
    if (busy) return sendJson(res, 409, { error: 'Sto ancora rispondendo al messaggio precedente' });
    busy = true;
    onStatus('Sto rispondendo…');

    res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' });
    const emit = (obj) => res.write(JSON.stringify(obj) + '\n');
    const engineName = cfg.engine;
    const model = cfg.models[engineName];
    const prompt = withMode(cfg.mode, text);

    try {
      let r;
      if (engineName === 'api') {
        r = await engines.api.send({
          text: prompt,
          model,
          system: SYSTEM_PROMPT,
          apiKey: config.apiKey(cfg),
          maxTokens: cfg.maxTokens,
          onDelta: (t) => emit({ t: 'delta', text: t }),
        });
        if (typeof r.costUsd === 'number') sessionCostUsd += r.costUsd;
      } else {
        r = await engines.subscription.send({
          text: prompt,
          model,
          claudePath: cfg.claudePath,
          onDelta: (t) => emit({ t: 'delta', text: t }),
        });
      }
      emit({
        t: 'done',
        engine: engineName,
        model: r.model || model,
        stopped: Boolean(r.stopped),
        usage: r.usage || null,
        costUsd: typeof r.costUsd === 'number' ? r.costUsd : null,
        sessionCostUsd,
      });
    } catch (e) {
      log(`Errore motore ${engineName}: ${e.message}`);
      emit({ t: 'error', message: e.message });
    } finally {
      busy = false;
      onStatus(statusLine());
      res.end();
    }
  }

  async function handleSettings(req, res) {
    const body = await readJson(req);
    if (body.engine === 'api' || body.engine === 'subscription') cfg.engine = body.engine;
    if (body.model && typeof body.model === 'string') cfg.models[cfg.engine] = body.model.slice(0, 200);
    if (body.mode && MODES[body.mode]) cfg.mode = body.mode;
    if (typeof body.apiKey === 'string') cfg.apiKey = body.apiKey.trim();
    if (typeof body.claudePath === 'string') cfg.claudePath = body.claudePath.trim();
    config.save(cfg);
    onStatus(statusLine());
    sendJson(res, 200, publicState());
  }

  async function handleModels(req, res, url) {
    const engine = url.searchParams.get('engine') || cfg.engine;
    if (engine === 'subscription') return sendJson(res, 200, { models: SUBSCRIPTION_MODELS });
    try {
      const models = await listModels(config.apiKey(cfg));
      sendJson(res, 200, { models });
    } catch (e) {
      sendJson(res, 200, { models: [], error: e.message });
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      // Protezione da DNS rebinding: accetta solo l'host locale esatto.
      if (req.headers.host !== `127.0.0.1:${boundPort}`) return sendJson(res, 403, { error: 'Host non consentito' });

      if (req.method === 'GET' && STATIC[url.pathname]) {
        const [file, type] = STATIC[url.pathname];
        const data = fs.readFileSync(path.join(uiDir, file));
        res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
        return res.end(data);
      }

      if (!url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Non trovato' });
      if (req.headers['x-pa-token'] !== token) return sendJson(res, 403, { error: 'Token non valido' });

      if (req.method === 'GET' && url.pathname === '/api/state') return sendJson(res, 200, publicState());
      if (req.method === 'GET' && url.pathname === '/api/models') return handleModels(req, res, url);
      if (req.method === 'POST' && url.pathname === '/api/settings') return handleSettings(req, res);
      if (req.method === 'POST' && url.pathname === '/api/chat') return handleChat(req, res);
      if (req.method === 'POST' && url.pathname === '/api/stop') {
        engines.api.stop();
        engines.subscription.stop();
        return sendJson(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/api/reset') {
        engines.api.reset();
        engines.subscription.reset();
        sessionCostUsd = 0;
        return sendJson(res, 200, publicState());
      }
      return sendJson(res, 404, { error: 'Non trovato' });
    } catch (e) {
      log(`Errore server: ${e.message}`);
      if (!res.headersSent) sendJson(res, 500, { error: e.message });
      else res.end();
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      boundPort = server.address().port;
      onStatus(statusLine());
      resolve({
        url: `http://127.0.0.1:${boundPort}/?t=${token}`,
        port: boundPort,
        token,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

module.exports = { createServer, VERSION };
