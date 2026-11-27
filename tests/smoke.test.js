'use strict';
// Test end-to-end senza rete: finto Live (script AbletonMCP), finto Claude Code per il motore
// Abbonamento e finta API per il motore Chiave API. Uso: node tests/smoke.test.js

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { startMockLive } = require('./mock_live');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pa-test-'));
process.env.PA_CONFIG_DIR = tmp;
delete process.env.ANTHROPIC_API_KEY;

// --- finta API di Anthropic ---
const apiRequests = [];
const mockApi = http.createServer((req, res) => {
  if (req.headers['x-api-key'] !== 'sk-test') {
    res.writeHead(401, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }));
  }
  if (req.method === 'GET' && req.url.startsWith('/v1/models')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ data: [
      { id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5' },
      { id: 'claude-sonnet-5-5', display_name: 'Claude Sonnet 5.5' },
    ] }));
  }
  if (req.method === 'POST' && req.url === '/v1/messages') {
    let b = '';
    req.on('data', (c) => { b += c; });
    req.on('end', () => {
      const body = JSON.parse(b);
      apiRequests.push(body);
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const ev = (event, data) => res.write(`event: ${event}\r\ndata: ${JSON.stringify(data)}\r\n\r\n`);
      const last = body.messages[body.messages.length - 1];
      const wantsTool = typeof last.content === 'string' && last.content.includes('#tool');
      ev('message_start', { type: 'message_start', message: { usage: { input_tokens: 10000, output_tokens: 1 } } });
      if (wantsTool) {
        // Primo passaggio: thinking firmato + richiesta di uno strumento, divisa in piu' pezzi.
        ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } });
        ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'Mi servono le note.' } });
        ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'FIRMA123' } });
        ev('content_block_stop', { type: 'content_block_stop', index: 0 });
        ev('content_block_start', { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } });
        ev('content_block_delta', { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Leggo il basso.' } });
        ev('content_block_stop', { type: 'content_block_stop', index: 1 });
        ev('content_block_start', { type: 'content_block_start', index: 2, content_block: { type: 'tool_use', id: 'toolu_1', name: 'get_clip_notes', input: {} } });
        ev('content_block_delta', { type: 'content_block_delta', index: 2, delta: { type: 'input_json_delta', partial_json: '{"track_index": 1, ' } });
        ev('content_block_delta', { type: 'content_block_delta', index: 2, delta: { type: 'input_json_delta', partial_json: '"slot_index": 0}' } });
        ev('content_block_stop', { type: 'content_block_stop', index: 2 });
        ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 100 } });
      } else {
        const toolResult = Array.isArray(last.content) && last.content.find((c) => c.type === 'tool_result');
        const text = toolResult ? `Visto: ${toolResult.content.split('\n')[0]}` : 'Prova API ok';
        ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } });
        ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'non mostrare' } });
        ev('content_block_stop', { type: 'content_block_stop', index: 0 });
        ev('content_block_start', { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } });
        for (const part of text.match(/[\s\S]{1,10}/g)) {
          ev('content_block_delta', { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: part } });
        }
        ev('content_block_stop', { type: 'content_block_stop', index: 1 });
        ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1500 } });
      }
      ev('message_stop', { type: 'message_stop' });
      res.end();
    });
    return;
  }
  res.writeHead(404);
  res.end();
});

async function main() {
  await new Promise((r) => mockApi.listen(0, '127.0.0.1', r));
  process.env.PA_API_BASE = `http://127.0.0.1:${mockApi.address().port}/v1`;
  const live = await startMockLive();

  const { createServer } = require('../device/lib/server');
  const srv = await createServer({ uiDir: path.join(__dirname, '..', 'device', 'ui'), livePort: live.port });
  const base = `http://127.0.0.1:${srv.port}`;
  const H = { 'x-pa-token': srv.token, 'content-type': 'application/json' };
  const get = (p) => fetch(base + p, { headers: H }).then((r) => r.json());
  const post = (p, b) => fetch(base + p, { method: 'POST', headers: H, body: JSON.stringify(b || {}) }).then((r) => r.json());
  const chat = async (text) => {
    const r = await fetch(base + '/api/chat', { method: 'POST', headers: H, body: JSON.stringify({ text }) });
    const events = (await r.text()).trim().split('\n').map((l) => JSON.parse(l));
    return {
      text: events.filter((e) => e.t === 'delta').map((e) => e.text).join(''),
      tools: events.filter((e) => e.t === 'tool').map((e) => e.label),
      live: events.find((e) => e.t === 'live'),
      last: events[events.length - 1],
    };
  };

  // Sicurezza: senza token o con Host diverso non si passa, MCP compreso.
  assert.strictEqual((await fetch(base + '/api/state')).status, 403, 'serve il token');
  assert.strictEqual((await fetch(base + '/mcp', { method: 'POST', body: '{}' })).status, 403, 'MCP senza token rifiutato');
  const page = await fetch(base + '/');
  assert.strictEqual(page.status, 200);
  assert.match(await page.text(), /Producer Assistant/);
  const rebinding = await new Promise((resolve) => {
    http.get({ host: '127.0.0.1', port: srv.port, path: '/api/state', headers: { host: 'evil.example:80', 'x-pa-token': srv.token } }, (r) => resolve(r.statusCode));
  });
  assert.strictEqual(rebinding, 403, 'Host estraneo rifiutato');

  // Il file MCP per Claude Code punta a questo server con il token.
  const mcpCfg = JSON.parse(fs.readFileSync(srv.mcpConfigFile, 'utf8'));
  assert.strictEqual(mcpCfg.mcpServers.live.url, `${base}/mcp`);

  let st = await get('/api/state');
  assert.strictEqual(st.engine, 'subscription');
  assert.strictEqual(st.useProject, true);

  // --- Collegamento con Live ---
  const ls = await get('/api/live');
  assert.deepStrictEqual(ls, { connected: true, headline: '4 tracce · 124 BPM · 4/4' });

  // --- Motore Abbonamento con il finto Claude Code ---
  const mock = path.join(__dirname, 'mock_claude.js');
  fs.chmodSync(mock, 0o755);
  await post('/api/settings', { claudePath: mock, model: 'opus', mode: 'mix' });
  let r = await chat('Kick e basso si coprono');
  assert.strictEqual(r.live.connected, true);
  assert.match(r.text, /Ricevuto \(opus, resume=no, tools="", mcp=si/);
  assert.match(r.text, /allowed=mcp__live__get_project_overview,mcp__live__get_clip_notes/);
  assert.match(r.text, /<progetto>\nTempo 124 BPM, metro 4\/4, lunghezza del brano 64 battute\./, 'il riassunto arriva a Claude');
  assert.match(r.text, /1\. "Basso è" MIDI/, 'i caratteri accentati spezzati tra pacchetti TCP si ricompongono');
  assert.match(r.text, /Locator: "Intro" a 1\.1; "Drop" a 17\.1/);
  assert.match(r.text, /clip in Arrangement: \[0\] "Kick 4\/4" da 9\.1 a 25\.1/);
  assert.match(r.text, /<\/progetto>\n\n\[Mix\] Kick e basso si coprono/);

  r = await chat('E adesso? #tool');
  assert.match(r.text, /resume=sess-1234/, 'il secondo messaggio riprende la sessione');
  assert.match(r.text, /\(Progetto invariato dall'ultimo messaggio\.\)/, 'progetto non rimandato se uguale');
  assert.match(r.text, /\n\nMCP producer-assistant-live, 4 strumenti\. Clip "Bass drop" \(traccia 1, slot 0\), lunghezza 1 battuta, 4 note\./, 'Claude Code usa gli strumenti via MCP');
  assert.deepStrictEqual(r.tools, ['Leggo le note: "Basso è", slot 0'], 'l\'interfaccia vede lo strumento usato');

  await post('/api/settings', { useProject: false });
  r = await chat('Senza progetto');
  assert.match(r.text, /mcp=no/);
  assert.ok(!r.text.includes('<progetto>'));
  assert.strictEqual(r.live, undefined);
  await post('/api/settings', { useProject: true });

  await post('/api/reset');
  r = await chat('Da capo');
  assert.match(r.text, /resume=no/, 'nuova chat = nuova sessione');
  assert.match(r.text, /<progetto>/, 'dopo una nuova chat il progetto si rimanda');

  process.env.MOCK_CLAUDE_FAIL = 'auth';
  r = await chat('ciao');
  assert.strictEqual(r.last.t, 'error');
  assert.match(r.last.message, /non e' collegato al tuo account/);
  delete process.env.MOCK_CLAUDE_FAIL;

  await post('/api/settings', { claudePath: path.join(tmp, 'non-esiste.exe') });
  r = await chat('ciao');
  assert.strictEqual(r.last.t, 'error');
  assert.match(r.last.message, /Non trovo Claude Code/);

  // --- Motore Chiave API con la finta API ---
  await post('/api/settings', { engine: 'api' });
  let models = await get('/api/models?engine=api');
  assert.match(models.error, /Manca la chiave API/);
  st = await post('/api/settings', { apiKey: 'sk-test' });
  assert.strictEqual(st.hasApiKey, true);
  assert.ok(!JSON.stringify(st).includes('sk-test'), 'la chiave non torna mai all\'interfaccia');
  models = await get('/api/models?engine=api');
  assert.deepStrictEqual(models.models.map((m) => m.id), ['claude-opus-5-5', 'claude-sonnet-5-5']);
  await post('/api/settings', { model: 'claude-opus-5-5', mode: 'arrangiamento' });

  r = await chat('Struttura per un brano house');
  assert.strictEqual(r.text, 'Prova API ok', 'il thinking non compare');
  assert.strictEqual(r.last.t, 'done');
  // 10.000 token in ingresso e 1.500 in uscita su Opus 5.5 = 0,04 + 0,03 = 0,07 dollari
  assert.strictEqual(r.last.costUsd, 0.07);
  let req0 = apiRequests[apiRequests.length - 1];
  assert.strictEqual(req0.model, 'claude-opus-5-5');
  assert.deepStrictEqual(req0.tools.map((t) => t.name), ['get_project_overview', 'get_clip_notes', 'get_arrangement_clip_notes', 'get_device_parameters']);
  assert.match(req0.messages[0].content, /^<progetto>\n/);
  assert.match(req0.messages[0].content, /\[Arrangiamento\] Struttura per un brano house$/);

  const before = apiRequests.length;
  r = await chat('Com\'e\' il basso? #tool');
  assert.strictEqual(apiRequests.length - before, 2, 'due passaggi: richiesta dello strumento e risposta');
  const second = apiRequests[apiRequests.length - 1];
  const asst = second.messages[second.messages.length - 2];
  assert.strictEqual(asst.role, 'assistant');
  assert.deepStrictEqual(asst.content.map((b) => b.type), ['thinking', 'text', 'tool_use']);
  assert.strictEqual(asst.content[0].signature, 'FIRMA123', 'il thinking torna all\'API con la sua firma');
  assert.deepStrictEqual(asst.content[2].input, { track_index: 1, slot_index: 0 });
  const toolRes = second.messages[second.messages.length - 1].content[0];
  assert.strictEqual(toolRes.type, 'tool_result');
  assert.strictEqual(toolRes.tool_use_id, 'toolu_1');
  assert.match(toolRes.content, /C1 \(36\) \| 1\.1 \(beat 0\) \| 0\.5 \| 110/);
  assert.match(toolRes.content, /G1 \(43\) \| 1\.3 \(beat 2\) \| 1 \| 100/);
  assert.strictEqual(r.text, 'Leggo il basso.\n\nVisto: Clip "Bass drop" (traccia 1, slot 0), lunghezza 1 battuta, 4 note.');
  assert.deepStrictEqual(r.tools, ['Leggo le note: "Basso è", slot 0']);
  assert.ok(second.messages[0].content.startsWith('<progetto>'));
  assert.match(second.messages[second.messages.length - 3].content, /^\(Progetto invariato/);

  // Strumenti diretti: parametri ed errori leggibili.
  const { LiveTools } = require('../device/lib/tools');
  const { LiveBridge } = require('../device/lib/live_bridge');
  const lt = new LiveTools(new LiveBridge({ port: live.port }));
  const params = await lt.run('get_device_parameters', { track_index: 1, device_index: 0 });
  assert.match(params.text, /\[1\] Filter 1 Freq = 1\.20 kHz/);
  const bad = await lt.run('get_device_parameters', { track_index: 1, device_index: 5 });
  assert.strictEqual(bad.isError, true);
  assert.match(bad.text, /Device index out of range/);
  const arr = await lt.run('get_arrangement_clip_notes', { track_index: 0, clip_index: 0 });
  assert.match(arr.text, /Clip "Kick 4\/4" \(traccia 0, Arrangement clip 0\), lunghezza 16 battute, 1 note\.\n.*\nC1 \(36\) \| 1\.1/);
  lt.bridge.close();

  // Live spento: la chat funziona lo stesso e lo dice.
  await live.close();
  await new Promise((r2) => setTimeout(r2, 50));
  r = await chat('Live e\' spento?');
  assert.strictEqual(r.live.connected, false);
  assert.match(r.live.error, /AbletonMCP come Control Surface/);
  assert.match(apiRequests[apiRequests.length - 1].messages.slice(-1)[0].content, /^\(Progetto non disponibile: Live non risponde/);
  assert.strictEqual(r.last.t, 'done');

  await post('/api/settings', { apiKey: 'sk-sbagliata' });
  r = await chat('ciao');
  assert.match(r.last.message, /Chiave API non valida/);

  const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'config.json'), 'utf8'));
  assert.strictEqual(saved.apiKey, 'sk-sbagliata', 'la chiave sta solo nel file di configurazione dell\'utente');

  await srv.close();
  mockApi.close();
  console.log('Tutti i test passati.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
