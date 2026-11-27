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

// Proposte che la finta API fa chiamare a Claude.
const PROPOSALS = {
  propose: {
    summary: 'Basso per il drop',
    actions: [
      { type: 'create_midi_track', name: 'Bass' },
      { type: 'load_device', track: 'Bass', path: 'instruments/Wavetable' },
      { type: 'create_clip', track: 'Bass', length_bars: 1, name: 'Bass drop', notes: [
        { pitch: 'C1', start: 0, duration: 0.5, velocity: 110 },
        { pitch: 43, start: 2, duration: 1 },
        { pitch: 'F1', start: 3, duration: 0.75, velocity: 90 },
      ] },
      { type: 'clip_to_arrangement', track: 'Bass', slot: 0, bar: 17 },
      { type: 'create_locator', name: 'Drop 2', bar: 33 },
      { type: 'set_tempo', bpm: 126 },
      { type: 'set_parameter', track: 'Basso è', device: 0, parameter: 'Filter 1 Freq', value: 0.4 },
    ],
  },
  propose2: {
    summary: 'Riverbero sugli FX',
    actions: [
      { type: 'create_audio_track', name: 'FX' },
      { type: 'load_device', track: 'FX', path: 'audio_effects/Riverbero' },
      { type: 'create_locator', name: 'Fine', bar: 40 },
    ],
  },
  propose3: { summary: 'Nome nuovo al pad', actions: [{ type: 'rename_track', track: 'Pad', name: 'Pad caldo' }] },
  propose4: { summary: 'Clip su traccia audio', actions: [{ type: 'create_clip', track: 'Vox', length_bars: 2 }] },
};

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
      const proposeTag = typeof last.content === 'string' && (last.content.match(/#(propose\d?)/) || [])[1];
      ev('message_start', { type: 'message_start', message: { usage: { input_tokens: 10000, output_tokens: 1 } } });
      if (proposeTag) {
        ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: `toolu_${proposeTag}`, name: 'propose_changes', input: {} } });
        ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(PROPOSALS[proposeTag]) } });
        ev('content_block_stop', { type: 'content_block_stop', index: 0 });
        ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 300 } });
      } else if (wantsTool) {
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
      events,
      proposal: (events.find((e) => e.t === 'proposal') || {}).proposal,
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
  assert.match(r.text, /\n\nMCP producer-assistant-live, 6 strumenti\. Clip "Bass drop" \(traccia 1, slot 0\), lunghezza 1 battuta, 4 note\./, 'Claude Code usa gli strumenti via MCP');
  assert.deepStrictEqual(r.tools, ['Leggo le note: "Basso è", slot 0'], 'l\'interfaccia vede lo strumento usato');

  // Proposta dal motore Abbonamento (via MCP): stessa anteprima, esito al messaggio dopo.
  r = await chat('Piu\' veloce #propose');
  assert.ok(r.proposal, 'anche Claude Code puo\' proporre modifiche');
  assert.deepStrictEqual(r.proposal.items.map((it) => it.text), ['Imposta il tempo a 128 BPM (ora 124)']);
  assert.match(r.text, /\n\nProposta #\d+ mostrata all'utente in anteprima \(1 azione\)/);
  await post('/api/proposal/discard', { id: r.proposal.id });
  r = await chat('Va bene cosi');
  assert.match(r.text, /\): \[La proposta #\d+ "Tempo piu' veloce" e' stata scartata dall'utente: niente e' cambiato nel set\.\]\n\n\(Progetto invariato/);
  assert.strictEqual(live.state.tempo, 124);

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
  assert.deepStrictEqual(req0.tools.map((t) => t.name), ['get_project_overview', 'get_clip_notes', 'get_arrangement_clip_notes', 'get_device_parameters', 'browse_library', 'propose_changes']);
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

  // --- Fase 3: proposte di modifica con anteprima e Applica ---
  r = await chat('Fammi un basso per il drop #propose');
  assert.ok(r.proposal, 'la proposta arriva all\'interfaccia');
  assert.strictEqual(r.proposal.status, 'pending');
  assert.deepStrictEqual(r.proposal.items.map((it) => it.text), [
    'Crea la traccia MIDI "Bass" in fondo',
    'Carica Wavetable su "Bass"',
    'Crea la clip "Bass drop" su "Bass", slot 0, 1 battuta, 3 note (C1–G1)',
    'Copia la clip "Bass drop" di "Bass" in Arrangement alla battuta 17',
    'Crea il locator "Drop 2" alla battuta 33',
    'Imposta il tempo a 126 BPM (ora 124)',
    'Imposta "Filter 1 Freq" di Wavetable su "Basso è" a 0.4',
  ]);
  assert.ok(r.tools.includes('Preparo le modifiche'));
  assert.strictEqual(live.state.tracks.length, 4, 'prima di Applica il set non cambia');
  let lastReq = apiRequests[apiRequests.length - 1];
  assert.match(lastReq.messages[lastReq.messages.length - 1].content[0].content, /^Proposta #\d+ mostrata all'utente in anteprima \(7 azioni\)/);
  const pid = r.proposal.id;

  let ap = await post('/api/proposal/apply', { id: pid });
  assert.strictEqual(ap.proposal.status, 'applied');
  assert.ok(ap.proposal.items.every((it) => it.result.ok));
  const bass = live.state.tracks[4];
  assert.strictEqual(bass.name, 'Bass');
  assert.strictEqual(bass.devices[0].name, 'Wavetable');
  assert.strictEqual(bass.slots[0].name, 'Bass drop');
  assert.strictEqual(bass.slots[0].length, 4);
  assert.deepStrictEqual(bass.slots[0].notes.map((n) => [n.pitch, n.start_time, n.duration, n.velocity]), [[36, 0, 0.5, 110], [43, 2, 1, 100], [41, 3, 0.75, 90]]);
  assert.deepStrictEqual(bass.arrangement.map((c) => [c.name, c.start_time]), [['Bass drop', 64]]);
  assert.ok(live.state.cues.some((c) => c.name === 'Drop 2' && c.time === 128));
  assert.strictEqual(live.state.tempo, 126);
  assert.strictEqual(live.state.tracks[1].devices[0].params[1].value, 0.4);
  assert.match(ap.proposal.items[6].result.detail, /ora 0\.4 \(prima 0\.53\)/);
  const again = await fetch(base + '/api/proposal/apply', { method: 'POST', headers: H, body: JSON.stringify({ id: pid }) });
  assert.strictEqual(again.status, 400, 'una proposta si applica una volta sola');

  r = await chat('Fatto, ora?');
  lastReq = apiRequests[apiRequests.length - 1];
  let firstMsg = lastReq.messages[lastReq.messages.length - 1].content;
  assert.match(firstMsg, new RegExp(`^\\[Esito della proposta #${pid} "Basso per il drop": l'utente l'ha applicata, tutte le 7 azioni sono riuscite\\.\\]\n\n<progetto>`));
  assert.match(firstMsg, /4\. "Bass" MIDI/, 'il riassunto aggiornato include la traccia nuova');
  assert.match(firstMsg, /Tempo 126 BPM/);

  // Esecuzione che si ferma a meta'
  r = await chat('Aggiungi un riverbero #propose2');
  ap = await post('/api/proposal/apply', { id: r.proposal.id });
  assert.strictEqual(ap.proposal.status, 'partial');
  assert.deepStrictEqual(ap.proposal.items.map((it) => it.result.ok), [true, false, false]);
  assert.match(ap.proposal.items[1].result.error, /non trovo "Riverbero" in audio_effects/);
  assert.strictEqual(ap.proposal.items[2].result.skipped, true);
  assert.ok(!live.state.cues.some((c) => c.name === 'Fine'), 'dopo un errore le azioni successive non partono');
  r = await chat('Cosa e\' successo?');
  lastReq = apiRequests[apiRequests.length - 1];
  firstMsg = lastReq.messages[lastReq.messages.length - 1].content;
  assert.match(firstMsg, /1 di 3 azioni riuscite\. L'azione 2 \("Carica Riverbero su "FX""\) non e' riuscita: non trovo "Riverbero"/);

  // Proposta scartata
  r = await chat('Rinomina il pad #propose3');
  const dp = await post('/api/proposal/discard', { id: r.proposal.id });
  assert.strictEqual(dp.proposal.status, 'discarded');
  assert.strictEqual(live.state.tracks[2].name, 'Pad');
  r = await chat('Ok');
  lastReq = apiRequests[apiRequests.length - 1];
  assert.match(lastReq.messages[lastReq.messages.length - 1].content, /^\[La proposta #\d+ "Nome nuovo al pad" e' stata scartata dall'utente/);

  // Proposta non valida: torna a Claude come errore, niente anteprima
  r = await chat('Clip sulla voce #propose4');
  assert.strictEqual(r.proposal, undefined);
  lastReq = apiRequests[apiRequests.length - 1];
  const errRes = lastReq.messages[lastReq.messages.length - 1].content[0];
  assert.strictEqual(errRes.is_error, true);
  assert.match(errRes.content, /Azione 1: la traccia "Vox" e' audio/);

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
