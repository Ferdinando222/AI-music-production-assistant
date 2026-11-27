'use strict';
// Server MCP minimo (trasporto HTTP, JSON-RPC 2.0) per il motore Abbonamento:
// Claude Code si collega qui e usa gli stessi strumenti di lettura del motore Chiave API.

const { TOOLS } = require('./tools');

function reply(res, status, obj) {
  if (obj === undefined) {
    res.writeHead(status);
    return res.end();
  }
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function createMcpHandler({ version, callTool }) {
  return async function handleMcp(req, res, msg) {
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
      return reply(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Richiesta non valida' } });
    }
    const { id, method, params } = msg;
    // Notifiche e risposte del client: nessun contenuto da restituire.
    if (id === undefined || id === null || !method) return reply(res, 202);

    let result;
    try {
      switch (method) {
        case 'initialize':
          result = {
            protocolVersion: (params && params.protocolVersion) || '2025-06-18',
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: 'producer-assistant-live', version },
            instructions: 'Strumenti di sola lettura sul progetto aperto in Ableton Live.',
          };
          break;
        case 'ping':
          result = {};
          break;
        case 'tools/list':
          result = { tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.input_schema })) };
          break;
        case 'tools/call': {
          const r = await callTool(params && params.name, (params && params.arguments) || {});
          result = { content: [{ type: 'text', text: r.text }], isError: Boolean(r.isError) };
          break;
        }
        default:
          return reply(res, 200, { jsonrpc: '2.0', id, error: { code: -32601, message: `Metodo non supportato: ${method}` } });
      }
    } catch (e) {
      return reply(res, 200, { jsonrpc: '2.0', id, error: { code: -32603, message: e.message } });
    }
    return reply(res, 200, { jsonrpc: '2.0', id, result });
  };
}

module.exports = { createMcpHandler };
