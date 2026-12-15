'use strict';
// Piccolo server locale (solo 127.0.0.1) che serve l'interfaccia caricata da jweb in Live
// e fa da ponte verso i due motori e verso Live. Ogni avvio genera un token: le richieste senza
// token, o con un Host diverso, vengono rifiutate, cosi' nessun sito web puo' usare il plugin.

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');

const config = require('./config');
const { MODES, SYSTEM_PROMPT, withMode } = require('./prompts');
const { ApiEngine, listModels } = require('./engine_api');
const { SubscriptionEngine, SUBSCRIPTION_MODELS, findClaude } = require('./engine_subscription');
const { LiveBridge } = require('./live_bridge');
const { LiveTools, TOOLS } = require('./tools');
const { createMcpHandler } = require('./mcp');
const { headline, summarize } = require('./live_context');
const { plan, execute, RESTORABLE } = require('./actions');
const { MixMeter, oneLine } = require('./loudness');
const { MaxLive } = require('./max_live');

const VERSION = '0.5.0';
const MCP_SERVER_NAME = 'live';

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
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function sha1(text) {
  return crypto.createHash('sha1').update(text).digest('hex');
}

function createServer({ uiDir, log = () => {}, onStatus = () => {}, onPin = () => {}, port = 0, livePort, meter = new MixMeter(), maxLive = new MaxLive() } = {}) {
  const token = crypto.randomBytes(16).toString('hex');
  let cfg = config.load();

  fs.mkdirSync(config.configDir(), { recursive: true });
  const systemPromptFile = path.join(config.configDir(), 'system-prompt.txt');
  fs.writeFileSync(systemPromptFile, SYSTEM_PROMPT, 'utf8');
  const mcpConfigFile = path.join(config.configDir(), 'mcp-live.json');

  const bridge = new LiveBridge(livePort ? { port: livePort } : {});
  const liveTools = new LiveTools(bridge, { maxLive, meter });
  const engines = {
    api: new ApiEngine(),
    subscription: new SubscriptionEngine({ workspaceDir: config.workspaceDir(), systemPromptFile }),
  };
  // Impronta dell'ultimo riassunto del progetto gia' mandato a ciascun motore.
  const lastContext = { api: null, subscription: null };
  let toolListener = null;
  let proposalListener = null;
  let currentEngine = null;
  let busy = false;
  let applying = false;
  let sessionCostUsd = 0;
  let boundPort = 0;

  // Proposte di modifica: Claude le crea, l'utente le applica o le scarta.
  const proposals = new Map();
  let proposalSeq = 0;
  // Esiti da comunicare a Claude all'inizio del prossimo messaggio, per motore.
  const reports = { api: [], subscription: [] };

  // Una misura nuova del mix si segnala a Claude con una riga; i dettagli con get_mix_analysis.
  meter.onResult = (r) => {
    if (r.tooShort) return;
    const what = r.label === 'reference' ? 'of reference' : 'of mix';
    const prefix = `[New measurement ${what}:`;
    for (const q of Object.values(reports)) {
      for (let k = q.length - 1; k >= 0; k--) if (q[k].startsWith(prefix)) q.splice(k, 1);
      q.push(`${prefix} ${oneLine(r)}. Details with get_mix_analysis.]`);
    }
  };

  function publicProposal(p) {
    const danger = p.items.some((it) => it.danger);
    return {
      id: p.id,
      summary: p.summary,
      status: p.status,
      ab: p.ab || null,
      saveHint: danger || p.items.length > 10,
      items: p.items.map((it, k) => {
        const r = p.results ? p.results[k] : null;
        return { text: it.text, danger: it.danger, result: r ? { ok: r.ok, skipped: r.skipped, error: r.error, detail: r.detail } : null };
      }),
    };
  }

  async function createProposal(input) {
    let snap;
    try {
      snap = await liveTools.snapshot();
    } catch (e) {
      return { text: `Non posso preparare modifiche: ${e.message}`, isError: true };
    }
    let items;
    try {
      items = plan(input && input.actions, snap);
    } catch (e) {
      return { text: `Invalid proposal: ${e.message}. Correct it and call propose_changes again.`, isError: true };
    }
    const p = { id: ++proposalSeq, summary: String((input && input.summary) || '').slice(0, 200), items, status: 'pending', engine: currentEngine || cfg.engine };
    proposals.set(p.id, p);
    if (proposalListener) proposalListener(publicProposal(p));
    return {
      text: `Proposal #${p.id} shown to the user for preview (${items.length} ${items.length === 1 ? 'action' : 'actions'}). It has not been applied yet: the user reviews it and clicks Apply or Discard, and the outcome will arrive at the start of their next message. Briefly explain what you proposed and why, without repeating the action list.`,
    };
  }

  async function runTool(name, input) {
    if (toolListener) toolListener(name, input);
    if (name === 'propose_changes') return createProposal(input);
    return liveTools.run(name, input);
  }

  async function applyProposal(id) {
    const p = proposals.get(id);
    if (!p) throw new Error('Proposal not found');
    if (p.status !== 'pending') throw new Error('Questa proposta e\' gia\' stata gestita');
    if (applying) throw new Error('Sto gia\' applicando un\'altra proposta');
    applying = true;
    p.status = 'applying';
    try {
      p.results = await execute(p.items, bridge, maxLive);
    } catch (e) {
      p.results = p.items.map(() => ({ ok: false, error: e.message }));
    } finally {
      applying = false;
    }
    const ok = p.results.filter((r) => r.ok).length;
    p.status = ok === p.items.length ? 'applied' : 'partial';
    // Proposte di soli parametri e mixer: si possono confrontare Prima e Dopo.
    if (p.status === 'applied' && p.items.every((it) => RESTORABLE.has(it.action.type)) && p.results.every((r) => r.restore)) {
      p.ab = 'after';
    }
    const label = p.summary ? ` "${p.summary}"` : '';
    if (p.status === 'applied') {
      const all = p.items.length === 1 ? 'the action succeeded' : `all ${p.items.length} actions succeeded`;
      reports[p.engine].push(`[Outcome for proposal #${p.id}${label}: the user applied it, ${all}.]`);
    } else {
      const k = p.results.findIndex((r) => !r.ok);
      reports[p.engine].push(`[Outcome for proposal #${p.id}${label}: ${ok} of ${p.items.length} actions succeeded. Action ${k + 1} ("${p.items[k].text}") failed: ${p.results[k].error}. Subsequent actions were not executed.]`);
    }
    return publicProposal(p);
  }

  // Confronto Prima/Dopo: rimette i valori grezzi di prima o quelli della proposta.
  async function abProposal(id, which) {
    const p = proposals.get(id);
    if (!p) throw new Error('Proposta non trovata');
    if (!p.ab) throw new Error('Questa proposta non si puo\' confrontare');
    if (which !== 'before' && which !== 'after') throw new Error('Scelta non valida');
    if (applying) throw new Error('Sto gia\' applicando un\'altra proposta');
    applying = true;
    try {
      // Le tracce si ritrovano per nome: nel frattempo potrebbero aver cambiato posizione.
      let names = [];
      try {
        names = ((await liveTools.snapshot()).tracks || []).map((t) => t.name);
      } catch (_) { /* restano gli indici salvati */ }
      const ops = p.results.map((r) => r.restore);
      for (const op of which === 'before' ? ops.slice().reverse() : ops) {
        let target = op.target;
        if (target.kind === 'track' && op.trackName) {
          const k = names.lastIndexOf(op.trackName);
          if (k >= 0) target = { kind: 'track', index: k };
        }
        await maxLive.request('set_raw', {
          kind: op.kind, target, send: op.send, device: op.device, parameter: op.parameter,
          value: which === 'before' ? op.before : op.after,
        });
      }
    } finally {
      applying = false;
    }
    p.ab = which;
    const label = p.summary ? ` "${p.summary}"` : '';
    const prefix = `[Comparison for proposal #${p.id}`;
    const q = reports[p.engine];
    for (let k = q.length - 1; k >= 0; k--) if (q[k].startsWith(prefix)) q.splice(k, 1);
    q.push(which === 'before'
      ? `${prefix}${label}: the user restored the previous values, so the changes are now INACTIVE.]`
      : `${prefix}${label}: the user restored the proposed values, so the changes are now active.]`);
    return publicProposal(p);
  }

  function discardProposal(id) {
    const p = proposals.get(id);
    if (!p) throw new Error('Proposta non trovata');
    if (p.status !== 'pending') throw new Error('Questa proposta e\' gia\' stata gestita');
    p.status = 'discarded';
    reports[p.engine].push(`[Proposal #${p.id}${p.summary ? ` "${p.summary}"` : ''} was discarded by the user: nothing in the set changed.]`);
    return publicProposal(p);
  }

  const handleMcp = createMcpHandler({ version: VERSION, callTool: runTool });

  function publicState() {
    return {
      version: VERSION,
      engine: cfg.engine,
      models: cfg.models,
      mode: cfg.mode,
      modes: MODES,
      useProject: cfg.useProject !== false,
      pinned: Boolean(cfg.pinned),
      hasApiKey: Boolean(config.apiKey(cfg)),
      apiKeyFromEnv: Boolean(!cfg.apiKey && process.env.ANTHROPIC_API_KEY),
      claudePath: cfg.claudePath,
      claudeDetected: findClaude(cfg.claudePath),
      busy,
      sessionCostUsd,
    };
  }

  function statusLine() {
    const engine = cfg.engine === 'api' ? 'API Key' : 'Subscription';
    return `Ready · ${engine} · ${cfg.models[cfg.engine]}`;
  }

  async function handleChat(req, res) {
    const body = await readJson(req);
    const text = String(body.text || '').trim();
    if (!text) return sendJson(res, 400, { error: 'Messaggio vuoto' });
    if (busy) return sendJson(res, 409, { error: 'Sto ancora rispondendo al messaggio precedente' });
    busy = true;
    onStatus('Sto rispondendo…');

    res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' });
    const emit = (obj) => {
      if (!res.writableEnded) res.write(JSON.stringify(obj) + '\n');
    };
    const engineName = cfg.engine;
    const model = cfg.models[engineName];
    const useProject = cfg.useProject !== false;

    // Stato del progetto: completo se e' cambiato, altrimenti solo una nota.
    let contextBlock = '';
    let contextHash = null;
    if (useProject) {
      try {
        const snap = await liveTools.snapshot();
        const overview = summarize(snap);
        contextHash = sha1(overview);
        contextBlock = lastContext[engineName] === contextHash
          ? "(Project unchanged since the last message.)\n\n"
          : `<project>\n${overview}\n</project>\n\n`;
        emit({ t: 'live', connected: true, headline: headline(snap) });
      } catch (e) {
        contextBlock = `(Project unavailable: ${e.message})\n\n`;
        emit({ t: 'live', connected: false, error: e.message });
      }
    }
    const pendingReports = reports[engineName].splice(0);
    const reportBlock = pendingReports.length ? `${pendingReports.join('\n')}\n\n` : '';
    const prompt = reportBlock + contextBlock + withMode(cfg.mode, text);
    currentEngine = engineName;
    toolListener = (name, input) => emit({ t: 'tool', label: liveTools.label(name, input) });
    proposalListener = (proposal) => emit({ t: 'proposal', proposal });

    try {
      let r;
      if (engineName === 'api') {
        r = await engines.api.send({
          text: prompt,
          model,
          system: SYSTEM_PROMPT,
          apiKey: config.apiKey(cfg),
          maxTokens: cfg.maxTokens,
          tools: useProject ? TOOLS : undefined,
          runTool,
          onDelta: (t) => emit({ t: 'delta', text: t }),
        });
        if (typeof r.costUsd === 'number') sessionCostUsd += r.costUsd;
      } else {
        r = await engines.subscription.send({
          text: prompt,
          model,
          claudePath: cfg.claudePath,
          mcpConfigFile: useProject ? mcpConfigFile : null,
          allowedTools: TOOLS.map((t) => `mcp__${MCP_SERVER_NAME}__${t.name}`),
          onDelta: (t) => emit({ t: 'delta', text: t }),
        });
      }
      if (contextHash) lastContext[engineName] = contextHash;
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
      // Gli esiti non arrivati a Claude restano per il prossimo messaggio.
      reports[engineName].unshift(...pendingReports);
      emit({ t: 'error', message: e.message });
    } finally {
      toolListener = null;
      proposalListener = null;
      currentEngine = null;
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
    if (typeof body.useProject === 'boolean') cfg.useProject = body.useProject;
    if (typeof body.pinned === 'boolean' && body.pinned !== Boolean(cfg.pinned)) {
      cfg.pinned = body.pinned;
      onPin(cfg.pinned);
    }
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

      const isApi = url.pathname.startsWith('/api/');
      const isMcp = url.pathname === '/mcp';
      if (!isApi && !isMcp) return sendJson(res, 404, { error: 'Non trovato' });
      if (req.headers['x-pa-token'] !== token) return sendJson(res, 403, { error: 'Token non valido' });

      if (isMcp) {
        if (req.method !== 'POST') {
          res.writeHead(405, { allow: 'POST' });
          return res.end();
        }
        return handleMcp(req, res, await readJson(req));
      }

      if (req.method === 'GET' && url.pathname === '/api/state') return sendJson(res, 200, publicState());
      if (req.method === 'GET' && url.pathname === '/api/live') return sendJson(res, 200, await liveTools.status());
      if (req.method === 'GET' && url.pathname === '/api/models') return handleModels(req, res, url);
      if (req.method === 'POST' && url.pathname === '/api/settings') return handleSettings(req, res);
      if (req.method === 'POST' && url.pathname === '/api/chat') return handleChat(req, res);
      if (req.method === 'POST' && ['/api/proposal/apply', '/api/proposal/discard', '/api/proposal/ab'].includes(url.pathname)) {
        const body = await readJson(req);
        const id = Number(body.id);
        try {
          let proposal;
          if (url.pathname.endsWith('apply')) proposal = await applyProposal(id);
          else if (url.pathname.endsWith('discard')) proposal = discardProposal(id);
          else proposal = await abProposal(id, body.which);
          return sendJson(res, 200, { proposal });
        } catch (e) {
          return sendJson(res, 400, { error: e.message });
        }
      }
      if (req.method === 'GET' && url.pathname === '/api/meter') return sendJson(res, 200, meter.status());
      if (req.method === 'POST' && url.pathname === '/api/capture/start') {
        const body = await readJson(req);
        try {
          if (!meter.available) throw new Error('Nessun segnale dal dispositivo: avvia la riproduzione in Live (le misure funzionano solo con il dispositivo sul Master).');
          meter.start(body.label);
          return sendJson(res, 200, meter.status());
        } catch (e) {
          return sendJson(res, 400, { error: e.message });
        }
      }
      if (req.method === 'POST' && url.pathname === '/api/capture/stop') {
        const result = meter.stop();
        return sendJson(res, 200, { result, status: meter.status() });
      }
      if (req.method === 'POST' && url.pathname === '/api/stop') {
        engines.api.stop();
        engines.subscription.stop();
        return sendJson(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/api/reset') {
        engines.api.reset();
        engines.subscription.reset();
        lastContext.api = null;
        lastContext.subscription = null;
        reports.api.length = 0;
        reports.subscription.length = 0;
        for (const p of proposals.values()) if (p.status === 'pending') p.status = 'discarded';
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
      // Config MCP per Claude Code: punta a questo server, con il token di questo avvio.
      const mcpConfig = {
        mcpServers: {
          [MCP_SERVER_NAME]: {
            type: 'http',
            url: `http://127.0.0.1:${boundPort}/mcp`,
            headers: { 'x-pa-token': token },
          },
        },
      };
      fs.writeFileSync(mcpConfigFile, JSON.stringify(mcpConfig, null, 2), { mode: 0o600 });
      onStatus(statusLine());
      onPin(Boolean(cfg.pinned));
      resolve({
        url: `http://127.0.0.1:${boundPort}/?t=${token}`,
        port: boundPort,
        token,
        mcpConfigFile,
        meter,
        maxLive,
        close: () => new Promise((r) => {
          bridge.close();
          server.close(r);
        }),
      });
    });
  });
}

module.exports = { createServer, VERSION };
