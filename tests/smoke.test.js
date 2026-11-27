'use strict';
// Test end-to-end senza rete: finto Claude Code per il motore Abbonamento e finta API per il
// motore Chiave API. Uso: node tests/smoke.test.js

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pa-test-'));
process.env.PA_CONFIG_DIR = tmp;
delete process.env.ANTHROPIC_API_KEY;

// --- finta API di Anthropic ---
let lastApiBody = null;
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
      lastApiBody = JSON.parse(b);
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const ev = (event, data) => res.write(`event: ${event}\r\ndata: ${JSON.stringify(data)}\r\n\r\n`);
      ev('message_start', { type: 'message_start', message: { usage: { input_tokens: 10000, output_tokens: 1 } } });
      ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'thinking' } });
      ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'non mostrare' } });
      ev('content_block_delta', { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Prova ' } });
      ev('content_block_delta', { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'API ok' } });
      ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1500 } });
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

  const { createServer } = require('../device/lib/server');
  const srv = await createServer({ uiDir: path.join(__dirname, '..', 'device', 'ui') });
  const base = `http://127.0.0.1:${srv.port}`;
  const H = { 'x-pa-token': srv.token, 'content-type': 'application/json' };
  const get = (p) => fetch(base + p, { headers: H }).then((r) => r.json());
  const post = (p, b) => fetch(base + p, { method: 'POST', headers: H, body: JSON.stringify(b || {}) }).then((r) => r.json());
  const chat = async (text) => {
    const r = await fetch(base + '/api/chat', { method: 'POST', headers: H, body: JSON.stringify({ text }) });
    const lines = (await r.text()).trim().split('\n').map((l) => JSON.parse(l));
    return { text: lines.filter((l) => l.t === 'delta').map((l) => l.text).join(''), last: lines[lines.length - 1] };
  };

  // Sicurezza: senza token o con Host diverso non si passa.
  assert.strictEqual((await fetch(base + '/api/state')).status, 403, 'serve il token');
  const page = await fetch(base + '/');
  assert.strictEqual(page.status, 200);
  assert.match(await page.text(), /Producer Assistant/);
  const rebinding = await new Promise((resolve) => {
    http.get({ host: '127.0.0.1', port: srv.port, path: '/api/state', headers: { host: 'evil.example:80', 'x-pa-token': srv.token } }, (r) => resolve(r.statusCode));
  });
  assert.strictEqual(rebinding, 403, 'Host estraneo rifiutato');

  // Stato iniziale
  let st = await get('/api/state');
  assert.strictEqual(st.engine, 'subscription');
  assert.strictEqual(st.hasApiKey, false);

  // --- Motore Abbonamento con il finto Claude Code ---
  const mock = path.join(__dirname, 'mock_claude.js');
  fs.chmodSync(mock, 0o755);
  await post('/api/settings', { claudePath: mock, model: 'opus', mode: 'mix' });
  let r = await chat('Kick e basso si coprono');
  assert.match(r.text, /Ricevuto \(opus, resume=no, tools=""\): \[Mix\] Kick e basso si coprono/);
  assert.strictEqual(r.last.t, 'done');
  r = await chat('E adesso?');
  assert.match(r.text, /resume=sess-1234/, 'il secondo messaggio riprende la sessione');
  await post('/api/reset');
  r = await chat('Da capo');
  assert.match(r.text, /resume=no/, 'nuova chat = nuova sessione');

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
  st = await post('/api/settings', { engine: 'api' });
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
  assert.strictEqual(lastApiBody.model, 'claude-opus-5-5');
  assert.strictEqual(lastApiBody.messages[0].content, '[Arrangiamento] Struttura per un brano house');
  r = await chat('Altro');
  assert.strictEqual(lastApiBody.messages.length, 3, 'la cronologia passa all\'API');
  assert.strictEqual(r.last.sessionCostUsd, 0.14);

  await post('/api/settings', { apiKey: 'sk-sbagliata' });
  r = await chat('ciao');
  assert.match(r.last.message, /Chiave API non valida/);

  // La chiave e' salvata nel file di configurazione dell'utente, non altrove.
  const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'config.json'), 'utf8'));
  assert.strictEqual(saved.apiKey, 'sk-sbagliata');

  await srv.close();
  mockApi.close();
  console.log('Tutti i test passati.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
