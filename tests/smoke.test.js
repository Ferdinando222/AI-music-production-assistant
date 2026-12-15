'use strict';
// Test end-to-end senza rete: finto Live (script AbletonMCP), finto Claude Code per il motore
// Abbonamento e finta API per il motore Chiave API. Uso: node tests/smoke.test.js

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { startMockLive } = require('./mock_live');
const { attachFakeMax } = require('./fake_max');
const { simulate, dbfs, toPacket } = require('./sim_audio');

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
  propose5: {
    summary: 'Bilanciamento',
    actions: [
      { type: 'set_volume', track: 'Kick', db: -6 },
      { type: 'set_pan', track: 'Pad', pan: -25 },
      { type: 'set_send', track: 'Basso è', send: 'A', db: -12 },
      { type: 'set_mute', track: 'Vox', mute: true },
      { type: 'set_volume', track: 'master', db: -1 },
      { type: 'create_midi_track', name: 'Sub', index: 0 },
      { type: 'set_volume', track: 'Sub', db: -3 },
      { type: 'set_volume', track: 'A-Reverb', db: -4.5 },
    ],
  },
  propose6: { summary: 'Mandata sul master', actions: [{ type: 'set_send', track: 'master', send: 0, db: -10 }] },
  propose7: {
    summary: 'Basso piu\' scuro e morbido',
    actions: [
      { type: 'set_parameter', track: 'Basso è', device: 0, parameter: 'Filter 1 Freq', display: '800 Hz' },
      { type: 'set_parameter', track: 'Basso è', device: 0, parameter: 'Amp Attack', display: '120 ms' },
      { type: 'set_parameter', track: 'Basso è', device: 0, parameter: 'Filter 1 Res', display: '35 %' },
      { type: 'set_parameter', track: 'Basso è', device: 0, parameter: 'Filter 1 Type', display: 'highpass' },
      { type: 'set_volume', track: 'Basso è', db: -2 },
    ],
  },
  propose8: {
    summary: 'Valori al limite',
    actions: [
      { type: 'set_parameter', track: 'Basso è', device: 0, parameter: 'Filter 1 Freq', display: '30 kHz' },
      { type: 'set_parameter', track: 'Basso è', device: 0, parameter: 'Filter 1 Freq', display: '800 ms' },
    ],
  },
  propose9: { summary: 'Scelta che non esiste', actions: [{ type: 'set_parameter', track: 'Basso è', device: 0, parameter: 'Filter 1 Type', display: 'Square' }] },
  propose10: { summary: 'Traccia e volume', actions: [{ type: 'create_audio_track', name: 'Perc' }, { type: 'set_volume', track: 'Perc', db: -8 }] },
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
      const proposeTag = typeof last.content === 'string' && (last.content.match(/#(propose\d*)/) || [])[1];
      const readTag = typeof last.content === 'string' && (last.content.match(/#(get_mixer|get_mix_analysis)/) || [])[1];
      ev('message_start', { type: 'message_start', message: { usage: { input_tokens: 10000, output_tokens: 1 } } });
      if (readTag) {
        ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: `toolu_${readTag}`, name: readTag, input: {} } });
        ev('content_block_stop', { type: 'content_block_stop', index: 0 });
        ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 50 } });
      } else if (proposeTag) {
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
  const pins = [];
  const srv = await createServer({ uiDir: path.join(__dirname, '..', 'device', 'ui'), livePort: live.port, onPin: (v) => pins.push(v) });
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
  // Sempre in primo piano: all'avvio Max riceve lo stato salvato, poi ogni cambio.
  assert.deepStrictEqual(pins, [false]);
  st = await post('/api/settings', { pinned: true });
  assert.strictEqual(st.pinned, true);
  await post('/api/settings', { pinned: true });
  assert.deepStrictEqual(pins, [false, true], 'si manda solo quando cambia');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(tmp, 'config.json'), 'utf8')).pinned, true, 'resta salvato');
  await post('/api/settings', { pinned: false });
  assert.deepStrictEqual(pins, [false, true, false]);
  assert.strictEqual(st.useProject, true);

  // --- Collegamento con Live ---
  const ls = await get('/api/live');
  assert.deepStrictEqual(ls, { connected: true, headline: '4 tracks · 124 BPM · 4/4' });

  // --- Motore Abbonamento con il finto Claude Code ---
  const mock = path.join(__dirname, 'mock_claude.js');
  fs.chmodSync(mock, 0o755);
  await post('/api/settings', { claudePath: mock, model: 'opus', mode: 'mix' });
  let r = await chat('Kick e basso si coprono');
  assert.strictEqual(r.live.connected, true);
  assert.match(r.text, /Ricevuto \(opus, resume=no, tools="", mcp=si/);
  assert.match(r.text, /allowed=mcp__live__get_project_overview,mcp__live__get_clip_notes/);
  assert.match(r.text, /<project>\nTempo 124 BPM, meter 4\/4, song length 64 bars\./, 'the summary reaches Claude');
  assert.match(r.text, /1\. "Basso è" MIDI/, 'i caratteri accentati spezzati tra pacchetti TCP si ricompongono');
  assert.match(r.text, /Locators: "Intro" at 1\.1; "Drop" at 17\.1/);
  assert.match(r.text, /Arrangement clips: \[0\] "Kick 4\/4" from 9\.1 to 25\.1/);
  assert.match(r.text, /<\/project>\n\n\[Mix\] Kick e basso si coprono/);

  r = await chat('E adesso? #tool');
  assert.match(r.text, /resume=sess-1234/, 'il secondo messaggio riprende la sessione');
  assert.match(r.text, /\(Project unchanged since the last message\.\)/, 'project not resent when unchanged');
  assert.match(r.text, /\n\nMCP producer-assistant-live, 8 tools\. Clip "Bass drop" \(track 1, slot 0\), length 1 bar, 4 notes\./, 'Claude Code uses tools through MCP');
  assert.deepStrictEqual(r.tools, ['Reading notes: "Basso è", slot 0'], 'interface sees the tool used');

  // Proposta dal motore Abbonamento (via MCP): stessa anteprima, esito al messaggio dopo.
  r = await chat('Piu\' veloce #propose');
  assert.ok(r.proposal, 'anche Claude Code puo\' proporre modifiche');
  assert.deepStrictEqual(r.proposal.items.map((it) => it.text), ['Set tempo to 128 BPM (from 124)']);
  assert.match(r.text, /\n\nProposal #\d+ shown to the user for preview \(1 action\)/);
  await post('/api/proposal/discard', { id: r.proposal.id });
  r = await chat('Va bene cosi');
  assert.match(r.text, /\): \[Proposal #\d+ "Tempo piu' veloce" was discarded by the user: nothing in the set changed\.\]\n\n\(Project unchanged/);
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
  assert.match(r.text, /<project>/, 'after a new chat, the project is resent');

  process.env.MOCK_CLAUDE_FAIL = 'auth';
  r = await chat('ciao');
  assert.strictEqual(r.last.t, 'error');
  assert.match(r.last.message, /is not connected to your account/);
  delete process.env.MOCK_CLAUDE_FAIL;

  await post('/api/settings', { claudePath: path.join(tmp, 'non-esiste.exe') });
  r = await chat('ciao');
  assert.strictEqual(r.last.t, 'error');
  assert.match(r.last.message, /Cannot find Claude Code/);

  // --- Motore Chiave API con la finta API ---
  await post('/api/settings', { engine: 'api' });
  let models = await get('/api/models?engine=api');
  assert.match(models.error, /Missing API key/);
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
  assert.deepStrictEqual(req0.tools.map((t) => t.name), ['get_project_overview', 'get_clip_notes', 'get_arrangement_clip_notes', 'get_device_parameters', 'get_mixer', 'get_mix_analysis', 'browse_library', 'propose_changes']);
  assert.match(req0.messages[0].content, /^<project>\n/);
  assert.match(req0.messages[0].content, /\[Arrangement\] Struttura per un brano house$/);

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
  assert.strictEqual(r.text, 'Leggo il basso.\n\nVisto: Clip "Bass drop" (track 1, slot 0), length 1 bar, 4 notes.');
  assert.deepStrictEqual(r.tools, ['Reading notes: "Basso è", slot 0']);
  assert.ok(second.messages[0].content.startsWith('<project>'));
  assert.match(second.messages[second.messages.length - 3].content, /^\(Project unchanged/);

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
  assert.match(arr.text, /Clip "Kick 4\/4" \(track 0, Arrangement clip 0\), length 16 bars, 1 notes\.\n.*\nC1 \(36\) \| 1\.1/);
  lt.bridge.close();

  // --- Fase 3: proposte di modifica con anteprima e Applica ---
  r = await chat('Fammi un basso per il drop #propose');
  assert.ok(r.proposal, 'la proposta arriva all\'interfaccia');
  assert.strictEqual(r.proposal.status, 'pending');
  assert.deepStrictEqual(r.proposal.items.map((it) => it.text), [
    'Create MIDI track "Bass" at the end',
    'Load Wavetable onto "Bass"',
    'Create clip "Bass drop" on "Bass", slot 0, 1 bar, 3 notes (C1–G1)',
    'Copy clip "Bass drop" from "Bass" to Arrangement at bar 17',
    'Create locator "Drop 2" at bar 33',
    'Set tempo to 126 BPM (from 124)',
    'Set "Filter 1 Freq" of Wavetable on "Basso è" to 0.4',
  ]);
  assert.ok(r.tools.includes('Preparing changes'));
  assert.strictEqual(live.state.tracks.length, 4, 'prima di Applica il set non cambia');
  let lastReq = apiRequests[apiRequests.length - 1];
  assert.match(lastReq.messages[lastReq.messages.length - 1].content[0].content, /^Proposal #\d+ shown to the user for preview \(7 actions\)/);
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
  assert.match(ap.proposal.items[6].result.detail, /ora 0\.4 \(prima 0\.593\)/);
  const again = await fetch(base + '/api/proposal/apply', { method: 'POST', headers: H, body: JSON.stringify({ id: pid }) });
  assert.strictEqual(again.status, 400, 'una proposta si applica una volta sola');

  r = await chat('Fatto, ora?');
  lastReq = apiRequests[apiRequests.length - 1];
  let firstMsg = lastReq.messages[lastReq.messages.length - 1].content;
  assert.match(firstMsg, new RegExp(`^\\[Outcome for proposal #${pid} "Basso per il drop": the user applied it, all 7 actions succeeded\\.\\]\n\n<project>`));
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
  assert.match(firstMsg, /1 of 3 actions succeeded\. Action 2 \("Load Riverbero onto "FX""\) failed: non trovo "Riverbero"/);

  // Proposta scartata
  r = await chat('Rinomina il pad #propose3');
  const dp = await post('/api/proposal/discard', { id: r.proposal.id });
  assert.strictEqual(dp.proposal.status, 'discarded');
  assert.strictEqual(live.state.tracks[2].name, 'Pad');
  r = await chat('Ok');
  lastReq = apiRequests[apiRequests.length - 1];
  assert.match(lastReq.messages[lastReq.messages.length - 1].content, /^\[Proposal #\d+ "Nome nuovo al pad" was discarded by the user/);

  // Proposta non valida: torna a Claude come errore, niente anteprima
  r = await chat('Clip sulla voce #propose4');
  assert.strictEqual(r.proposal, undefined);
  lastReq = apiRequests[apiRequests.length - 1];
  const errRes = lastReq.messages[lastReq.messages.length - 1].content[0];
  assert.strictEqual(errRes.is_error, true);
  assert.match(errRes.content, /Invalid proposal: Action 1: track "Vox" is audio/);

  // --- Fase 4: mixer (ponte v8) e misure del mix ---
  // Prima di collegare il finto Max il mixer non c'e', e senza segnale non si misura.
  r = await chat('Com\'e\' il mixer? #get_mixer');
  lastReq = apiRequests[apiRequests.length - 1];
  assert.match(lastReq.messages[lastReq.messages.length - 1].content[0].content, /read and adjusted only with the device loaded in Live/);
  const noSignal = await fetch(base + '/api/capture/start', { method: 'POST', headers: H, body: JSON.stringify({ label: 'mix' }) });
  assert.strictEqual(noSignal.status, 400);
  assert.match((await noSignal.json()).error, /Nessun segnale/);

  attachFakeMax(live.state, srv.maxLive);
  r = await chat('Com\'e\' il mixer? #get_mixer');
  assert.deepStrictEqual(r.tools, ['Reading mixer']);
  lastReq = apiRequests[apiRequests.length - 1];
  const mixerText = lastReq.messages[lastReq.messages.length - 1].content[0].content;
  assert.match(mixerText, /0\. "Kick": volume 0\.0 dB, pan C, sends: A-Reverb -inf dB/);
  assert.match(mixerText, /2\. "Pad": volume -3\.4 dB, pan 10L, sends: A-Reverb -18\.2 dB · muted/);
  assert.match(mixerText, /Return tracks:\n"A-Reverb": volume 0\.0 dB, pan C/);
  assert.match(mixerText, /Master: volume 0\.0 dB, pan C$/);

  r = await chat('Sistema i livelli #propose5');
  assert.deepStrictEqual(r.proposal.items.map((it) => it.text), [
    'Set volume for "Kick" to -6 dB',
    'Set pan for "Pad" to 25L',
    'Set send to "A-Reverb" for "Basso è" to -12 dB',
    'Mute "Vox"',
    'Set volume for Master to -1 dB',
    'Create MIDI track "Sub" at position 0',
    'Set volume for "Sub" to -3 dB',
    'Set volume for "A-Reverb" to -4.5 dB',
  ]);
  ap = await post('/api/proposal/apply', { id: r.proposal.id });
  assert.strictEqual(ap.proposal.status, 'applied', JSON.stringify(ap.proposal.items.map((it) => it.result)));
  assert.strictEqual(ap.proposal.items[0].result.detail, 'prima 0.0 dB, ora -6.0 dB');
  const { volumeText } = require('./fake_max');
  const byName = (n) => live.state.tracks.find((t) => t.name === n);
  assert.strictEqual(volumeText(byName('Kick').volume), '-6.0 dB');
  assert.strictEqual(byName('Pad').panning, -0.5);
  assert.strictEqual((40 * Math.log10(byName('Basso è').sends[0].value)).toFixed(1), '-12.0');
  assert.strictEqual(byName('Vox').mute, true);
  assert.strictEqual(volumeText(live.state.master.volume), '-1.0 dB');
  assert.strictEqual(live.state.tracks[0].name, 'Sub', 'la traccia nuova e\' in posizione 0');
  assert.strictEqual(volumeText(live.state.tracks[0].volume), '-3.0 dB', 'il volume va alla traccia appena creata, non a quella che era in posizione 0');
  assert.strictEqual(volumeText(live.state.returns[0].volume), '-4.5 dB');

  r = await chat('Mandata sul master #propose6');
  assert.strictEqual(r.proposal, undefined);
  lastReq = apiRequests[apiRequests.length - 1];
  assert.match(lastReq.messages[lastReq.messages.length - 1].content[0].content, /the Master has no sends/);

  // Misura del mix: Max manda un pacchetto ogni 100 ms mentre il brano suona.
  const feed = (blocks) => blocks.forEach((b) => srv.meter.push(toPacket(b)));
  feed(simulate(48000, [{ seconds: 1, ampL: dbfs(-14), ampR: dbfs(-14) }]));
  let ms = await get('/api/meter');
  assert.strictEqual(ms.available, true);
  let started = await post('/api/capture/start', { label: 'mix' });
  assert.strictEqual(started.capture.label, 'mix');
  feed(simulate(48000, [{ seconds: 30, ampL: dbfs(-14), ampR: dbfs(-14) }]));
  ms = await get('/api/meter');
  assert.strictEqual(ms.capture.seconds, 30);
  assert.ok(Math.abs(ms.live.shortTerm + 14) < 0.1, `short-term ${ms.live.shortTerm}`);
  const stopped = await post('/api/capture/stop');
  assert.ok(Math.abs(stopped.result.integrated + 14) < 0.1, `integrato ${stopped.result.integrated}`);
  assert.strictEqual(stopped.status.results.mix.label, 'mix');

  // Il riferimento, piu' forte di 4 dB e solo a sinistra in parte.
  await post('/api/capture/start', { label: 'reference' });
  feed(simulate(48000, [{ seconds: 20, ampL: dbfs(-10), ampR: dbfs(-10) }]));
  await post('/api/capture/stop');

  r = await chat('Com\'e\' il mix? #get_mix_analysis');
  lastReq = apiRequests[apiRequests.length - 1];
  const firstOfTurn = lastReq.messages.slice().reverse().find((m) => m.role === 'user' && typeof m.content === 'string').content;
  assert.match(firstOfTurn, /^\[New measurement of mix: 30 s, integrated -14\.0 LUFS, short-term max -14\.0 LUFS, peak -14\.0 dBFS, LRA 0\.0 LU, correlation 1\.00\. Details with get_mix_analysis\.\]\n\[New measurement of reference: 20 s, integrated -10\.0 LUFS/);
  const analysisText = lastReq.messages[lastReq.messages.length - 1].content[0].content;
  assert.match(analysisText, /Measured duration: 30\.0 s\nIntegrated loudness: -14\.0 LUFS/);
  assert.match(analysisText, /Measured duration: 20\.0 s\nIntegrated loudness: -10\.0 LUFS/);
  assert.match(analysisText, /Average stereo correlation: 1\.00/);
  assert.match(analysisText, /Octave bands, dB relative to the average \(pink noise = flat\): 31 \+?0\.0/);

  // --- Fase 5: sound design ---
  const { display: shownAs } = require('./param_display');
  const wt = () => byName('Basso è').devices[0].params;
  const pv = (n) => wt().find((x) => x.name === n);
  const bassIdx = live.state.tracks.indexOf(byName('Basso è'));

  // I parametri arrivano con la scheda del dispositivo e le regole generali.
  const ltools = new (require('../device/lib/tools').LiveTools)(new (require('../device/lib/live_bridge').LiveBridge)({ port: live.port }));
  const params5 = await ltools.run('get_device_parameters', { track_index: bassIdx, device_index: 0 });
  assert.match(params5.text, /\[2\] Filter 1 Res = 20 %/);
  assert.match(params5.text, /\[4\] Filter 1 Type = Lowpass/);
  assert.match(params5.text, /Scheda di Wavetable:\nWavetable: due oscillatori wavetable/);
  assert.match(params5.text, /Regole generali di sound design/);
  ltools.bridge.close();

  const volBefore = byName('Basso è').volume;
  r = await chat('Rendi il basso piu\' scuro e morbido #propose7');
  assert.deepStrictEqual(r.proposal.items.map((it) => it.text), [
    'Set "Filter 1 Freq" of Wavetable on "Basso è" to 800 Hz',
    'Set "Amp Attack" of Wavetable on "Basso è" to 120 ms',
    'Set "Filter 1 Res" of Wavetable on "Basso è" to 35 %',
    'Set "Filter 1 Type" of Wavetable on "Basso è" to highpass',
    'Set volume for "Basso è" to -2 dB',
  ]);
  ap = await post('/api/proposal/apply', { id: r.proposal.id });
  assert.strictEqual(ap.proposal.status, 'applied', JSON.stringify(ap.proposal.items.map((it) => it.result)));
  assert.strictEqual(ap.proposal.ab, 'after', 'proposta di soli parametri: si puo\' confrontare');
  assert.strictEqual(shownAs(pv('Filter 1 Freq'), pv('Filter 1 Freq').value), '800 Hz');
  assert.strictEqual(shownAs(pv('Amp Attack'), pv('Amp Attack').value), '120 ms');
  assert.strictEqual(shownAs(pv('Filter 1 Res'), pv('Filter 1 Res').value), '35 %');
  assert.strictEqual(pv('Filter 1 Type').value, 1);
  assert.strictEqual(ap.proposal.items[0].result.detail, 'ora 800 Hz (prima 317 Hz)');
  assert.strictEqual(ap.proposal.items[3].result.detail, 'ora Highpass (prima Lowpass)');
  assert.ok(!JSON.stringify(ap.proposal).includes('restore'), 'i valori interni non vanno all\'interfaccia');
  const after = { f: pv('Filter 1 Freq').value, a: pv('Amp Attack').value, vol: byName('Basso è').volume };

  let ab = await post('/api/proposal/ab', { id: r.proposal.id, which: 'before' });
  assert.strictEqual(ab.proposal.ab, 'before');
  assert.strictEqual(pv('Filter 1 Freq').value, 0.4);
  assert.strictEqual(pv('Amp Attack').value, 0);
  assert.strictEqual(pv('Filter 1 Res').value, 0.2);
  assert.strictEqual(pv('Filter 1 Type').value, 0);
  assert.strictEqual(byName('Basso è').volume, volBefore);
  ab = await post('/api/proposal/ab', { id: r.proposal.id, which: 'after' });
  assert.strictEqual(ab.proposal.ab, 'after');
  assert.deepStrictEqual({ f: pv('Filter 1 Freq').value, a: pv('Amp Attack').value, vol: byName('Basso è').volume }, after);
  await post('/api/proposal/ab', { id: r.proposal.id, which: 'before' });

  r = await chat('Valori al limite #propose8');
  ap = await post('/api/proposal/apply', { id: r.proposal.id });
  assert.strictEqual(ap.proposal.status, 'partial');
  assert.strictEqual(ap.proposal.ab, null);
  assert.match(ap.proposal.items[0].result.detail, /^ora 20\.00 kHz \(prima 317 Hz\), fermato al massimo del parametro$/);
  assert.match(ap.proposal.items[1].result.error, /Unita' diversa: il parametro si misura come "20 Hz"/);
  lastReq = apiRequests[apiRequests.length - 1];
  // L'ultimo messaggio dell'utente porta lo stato del confronto della proposta precedente.
  assert.match(lastReq.messages.slice().reverse().find((m) => m.role === 'user' && typeof m.content === 'string').content,
    /^\[Outcome for proposal #\d+ "Basso piu' scuro e morbido": the user applied it, all 5 actions succeeded\.\]\n\[Comparison for proposal #\d+ "Basso piu' scuro e morbido": the user restored the previous values, so the changes are now INACTIVE\.\]\n/);

  r = await chat('Onda quadra #propose9');
  ap = await post('/api/proposal/apply', { id: r.proposal.id });
  assert.match(ap.proposal.items[0].result.error, /"Square" is not one of the choices: Lowpass, Highpass, Bandpass, Notch, Morph/);

  r = await chat('Traccia e volume #propose10');
  ap = await post('/api/proposal/apply', { id: r.proposal.id });
  assert.strictEqual(ap.proposal.status, 'applied');
  assert.strictEqual(ap.proposal.ab, null, 'con una traccia nuova niente confronto: si annulla con Ctrl+Z');
  const noAb = await fetch(base + '/api/proposal/ab', { method: 'POST', headers: H, body: JSON.stringify({ id: r.proposal.id, which: 'before' }) });
  assert.strictEqual(noAb.status, 400);

  // Live spento: la chat funziona lo stesso e lo dice.
  await live.close();
  await new Promise((r2) => setTimeout(r2, 50));
  r = await chat('Live e\' spento?');
  assert.strictEqual(r.live.connected, false);
  assert.match(r.live.error, /AbletonMCP as the Control Surface/);
  assert.match(apiRequests[apiRequests.length - 1].messages.slice(-1)[0].content, /^\(Project unavailable: Live is not responding/m);
  assert.strictEqual(r.last.t, 'done');

  await post('/api/settings', { apiKey: 'sk-sbagliata' });
  r = await chat('ciao');
  assert.match(r.last.message, /Invalid API key/);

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
