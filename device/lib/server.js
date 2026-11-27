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
const { plan, execute } = require('./actions');

const VERSION = '0.3.0';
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

function createServer({ uiDir, log = () => {}, onStatus = () => {}, port = 0, livePort } = {}) {
  const token = crypto.randomBytes(16).toString('hex');
  let cfg = config.load();

  fs.mkdirSync(config.configDir(), { recursive: true });
  const systemPromptFile = path.join(config.configDir(), 'system-prompt.txt');
  fs.writeFileSync(systemPromptFile, SYSTEM_PROMPT, 'utf8');
  const mcpConfigFile = path.join(config.configDir(), 'mcp-live.json');

  const bridge = new LiveBridge(livePort ? { port: livePort } : {});
  const liveTools = new LiveTools(bridge);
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

  function publicProposal(p) {
    const danger = p.items.some((it) => it.danger);
    return {
      id: p.id,
      summary: p.summary,
      status: p.status,
      saveHint: danger || p.items.length > 10,
      items: p.items.map((it, k) => ({ text: it.text, danger: it.danger, result: p.results ? p.results[k] : null })),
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
      return { text: `Proposta non valida: ${e.message}. Correggi e chiama di nuovo propose_changes.`, isError: true };
    }
    const p = { id: ++proposalSeq, summary: String((input && input.summary) || '').slice(0, 200), items, status: 'pending', engine: currentEngine || cfg.engine };
    proposals.set(p.id, p);
    if (proposalListener) proposalListener(publicProposal(p));
    return {
      text: `Proposta #${p.id} mostrata all'utente in anteprima (${items.length} ${items.length === 1 ? 'azione' : 'azioni'}). Non e' ancora applicata: l'utente la controlla e preme Applica o Scarta, e l'esito ti arriva all'inizio del suo prossimo messaggio. Ora spiega in breve cosa hai proposto e perche', senza ripetere l'elenco delle azioni.`,
    };
  }

  async function runTool(name, input) {
    if (toolListener) toolListener(name, input);
    if (name === 'propose_changes') return createProposal(input);
    return liveTools.run(name, input);
  }

  async function applyProposal(id) {
    const p = proposals.get(id);
    if (!p) throw new Error('Proposta non trovata');
    if (p.status !== 'pending') throw new Error('Questa proposta e\' gia\' stata gestita');
    if (applying) throw new Error('Sto gia\' applicando un\'altra proposta');
    applying = true;
    p.status = 'applying';
    try {
      p.results = await execute(p.items, bridge);
    } catch (e) {
      p.results = p.items.map(() => ({ ok: false, error: e.message }));
    } finally {
      applying = false;
    }
    const ok = p.results.filter((r) => r.ok).length;
    p.status = ok === p.items.length ? 'applied' : 'partial';
    const label = p.summary ? ` "${p.summary}"` : '';
    if (p.status === 'applied') {
      const all = p.items.length === 1 ? "l'azione e' riuscita" : `tutte le ${p.items.length} azioni sono riuscite`;
      reports[p.engine].push(`[Esito della proposta #${p.id}${label}: l'utente l'ha applicata, ${all}.]`);
    } else {
      const k = p.results.findIndex((r) => !r.ok);
      reports[p.engine].push(`[Esito della proposta #${p.id}${label}: ${ok} di ${p.items.length} azioni riuscite. L'azione ${k + 1} ("${p.items[k].text}") non e' riuscita: ${p.results[k].error}. Le azioni successive non sono state eseguite.]`);
    }
    return publicProposal(p);
  }

  function discardProposal(id) {
    const p = proposals.get(id);
    if (!p) throw new Error('Proposta non trovata');
    if (p.status !== 'pending') throw new Error('Questa proposta e\' gia\' stata gestita');
    p.status = 'discarded';
    reports[p.engine].push(`[La proposta #${p.id}${p.summary ? ` "${p.summary}"` : ''} e' stata scartata dall'utente: niente e' cambiato nel set.]`);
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
          ? "(Progetto invariato dall'ultimo messaggio.)\n\n"
          : `<progetto>\n${overview}\n</progetto>\n\n`;
        emit({ t: 'live', connected: true, headline: headline(snap) });
      } catch (e) {
        contextBlock = `(Progetto non disponibile: ${e.message})\n\n`;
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
      if (req.method === 'POST' && (url.pathname === '/api/proposal/apply' || url.pathname === '/api/proposal/discard')) {
        const body = await readJson(req);
        const id = Number(body.id);
        try {
          const proposal = url.pathname.endsWith('apply') ? await applyProposal(id) : discardProposal(id);
          return sendJson(res, 200, { proposal });
        } catch (e) {
          return sendJson(res, 400, { error: e.message });
        }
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
      resolve({
        url: `http://127.0.0.1:${boundPort}/?t=${token}`,
        port: boundPort,
        token,
        mcpConfigFile,
        close: () => new Promise((r) => {
          bridge.close();
          server.close(r);
        }),
      });
    });
  });
}

module.exports = { createServer, VERSION };
