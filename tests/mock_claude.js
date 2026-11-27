#!/usr/bin/env node
'use strict';
// Finto Claude Code per i test: legge il messaggio da stdin e risponde in formato stream-json,
// come fa `claude -p --output-format stream-json --verbose --include-partial-messages`.

const args = process.argv.slice(2);
const get = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : null;
};

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { input += c; });
process.stdin.on('end', () => {
  const session = get('--resume') || 'sess-1234';
  const model = get('--model') || 'default';
  const emit = (o) => process.stdout.write(JSON.stringify(o) + '\n');

  if (process.env.MOCK_CLAUDE_FAIL === 'auth') {
    emit({ type: 'system', subtype: 'init', session_id: session, model: 'claude-sonnet-5-5' });
    emit({ type: 'assistant', error: 'authentication_failed', message: { content: [{ type: 'text', text: 'Not logged in · Please run /login' }] } });
    emit({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in · Please run /login', session_id: session });
    process.exit(1);
  }

  emit({ type: 'system', subtype: 'init', session_id: session, model: `claude-${model}-test` });
  const reply = `Ricevuto (${model}, resume=${get('--resume') || 'no'}, tools="${get('--tools')}"): ${input.trim()}`;
  emit({ type: 'stream_event', event: { type: 'message_start' } });
  for (const part of reply.match(/.{1,12}/g)) {
    emit({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: part } } });
  }
  emit({ type: 'assistant', message: { content: [{ type: 'text', text: reply }] } });
  emit({ type: 'result', subtype: 'success', is_error: false, result: reply, session_id: session, total_cost_usd: 0.0123 });
});
