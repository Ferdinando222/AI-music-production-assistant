#!/usr/bin/env node
'use strict';
// Finto Claude Code per i test: legge il messaggio da stdin e risponde in formato stream-json,
// come fa `claude -p --output-format stream-json --verbose --include-partial-messages`.
// Se il messaggio contiene "#tool" usa il server MCP del plugin indicato in --mcp-config.

const fs = require('fs');

const args = process.argv.slice(2);
const get = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : null;
};
const allowed = (() => {
  const i = args.indexOf('--allowedTools');
  return i >= 0 ? args.slice(i + 1).filter((a) => !a.startsWith('--')) : [];
})();

async function mcpCall(cfgFile, method, params, id) {
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8')).mcpServers.live;
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: { ...cfg.headers, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  });
  return res.json();
}

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { input += c; });
process.stdin.on('end', async () => {
  const session = get('--resume') || 'sess-1234';
  const model = get('--model') || 'default';
  const emit = (o) => process.stdout.write(JSON.stringify(o) + '\n');
  const say = (text) => {
    emit({ type: 'stream_event', event: { type: 'message_start' } });
    for (const part of text.match(/[\s\S]{1,12}/g)) {
      emit({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: part } } });
    }
    emit({ type: 'assistant', message: { content: [{ type: 'text', text }] } });
  };

  if (process.env.MOCK_CLAUDE_FAIL === 'auth') {
    emit({ type: 'system', subtype: 'init', session_id: session, model: 'claude-sonnet-5-5' });
    emit({ type: 'assistant', error: 'authentication_failed', message: { content: [{ type: 'text', text: 'Not logged in · Please run /login' }] } });
    emit({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in · Please run /login', session_id: session });
    process.exit(1);
  }

  emit({ type: 'system', subtype: 'init', session_id: session, model: `claude-${model}-test` });
  const mcp = get('--mcp-config');
  say(`Ricevuto (${model}, resume=${get('--resume') || 'no'}, tools="${get('--tools')}", mcp=${mcp ? 'si' : 'no'}, allowed=${allowed.join(',')}): ${input.trim()}`);

  if (mcp && input.includes('#propose')) {
    const call = await mcpCall(mcp, 'tools/call', { name: 'propose_changes', arguments: { summary: 'Tempo piu\' veloce', actions: [{ type: 'set_tempo', bpm: 128 }] } }, 4);
    say(call.result.content[0].text.split('.')[0]);
  }
  if (mcp && input.includes('#tool')) {
    const init = await mcpCall(mcp, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'mock', version: '1' } }, 1);
    const list = await mcpCall(mcp, 'tools/list', {}, 2);
    const call = await mcpCall(mcp, 'tools/call', { name: 'get_clip_notes', arguments: { track_index: 1, slot_index: 0 } }, 3);
    say(`MCP ${init.result.serverInfo.name}, ${list.result.tools.length} strumenti. ${call.result.content[0].text.split('\n')[0]}`);
  }
  emit({ type: 'result', subtype: 'success', is_error: false, result: 'ok', session_id: session, total_cost_usd: 0.0123 });
});
