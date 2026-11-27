'use strict';
// Motore "Abbonamento": usa Claude Code installato sul computer dell'utente, collegato al suo
// account Claude (Pro, Max...). Ogni messaggio lancia `claude -p` e legge la risposta in streaming.
// Il plugin non vede mai le credenziali: il login lo fa l'utente in Claude Code.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { lineReader } = require('./util');

const SUBSCRIPTION_MODELS = [
  { id: 'default', label: 'Predefinito del piano' },
  { id: 'opus', label: 'Opus' },
  { id: 'sonnet', label: 'Sonnet' },
  { id: 'haiku', label: 'Haiku' },
  { id: 'fable', label: 'Fable (se il piano lo include)' },
];

function candidatePaths() {
  const home = os.homedir();
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    return [
      path.join(home, '.local', 'bin', 'claude.exe'),
      path.join(localAppData, 'Programs', 'claude', 'claude.exe'),
      path.join(appData, 'npm', 'claude.cmd'),
    ];
  }
  return [
    path.join(home, '.local', 'bin', 'claude'),
    path.join(home, '.claude', 'local', 'claude'),
    '/opt/homebrew/bin/claude',
    '/usr/local/bin/claude',
  ];
}

// Restituisce il percorso di Claude Code, oppure 'claude' se va cercato nel PATH.
function findClaude(configured) {
  if (configured) return configured;
  for (const p of candidatePaths()) {
    try {
      if (fs.statSync(p).isFile()) return p;
    } catch (_) { /* non c'e' */ }
  }
  return 'claude';
}

function quoteForCmd(arg) {
  return `"${String(arg).replace(/"/g, '\\"')}"`;
}

function friendlyError(raw, errorKind) {
  const text = String(raw || '').trim();
  if (errorKind === 'authentication_failed' || /not logged in|\/login/i.test(text)) {
    return 'Claude Code non e\' collegato al tuo account. Apri un terminale, scrivi "claude", usa /login con il tuo account Claude e poi riprova.';
  }
  if (errorKind === 'rate_limit' || /usage limit|rate limit/i.test(text)) {
    return `Hai raggiunto un limite di utilizzo del tuo piano. ${text}`;
  }
  if (errorKind === 'model_not_found') {
    return `Il modello scelto non e' disponibile con il tuo piano. Scegline un altro. ${text}`;
  }
  return text || 'Claude Code si e\' fermato senza risposta.';
}

class SubscriptionEngine {
  constructor({ workspaceDir, systemPromptFile }) {
    this.workspaceDir = workspaceDir;
    this.systemPromptFile = systemPromptFile;
    this.sessionId = null;
    this.child = null;
    this.stopped = false;
  }

  reset() {
    this.sessionId = null;
  }

  stop() {
    if (this.child) {
      this.stopped = true;
      this.child.kill();
    }
  }

  // mcpConfigFile: file con il server MCP del plugin (strumenti su Live), o null per non darli.
  // allowedTools: nomi completi degli strumenti MCP che Claude puo' usare senza chiedere.
  send({ text, model, claudePath, mcpConfigFile, allowedTools, onDelta }) {
    return new Promise((resolve, reject) => {
      const exe = findClaude(claudePath);
      const args = [
        '-p',
        '--output-format', 'stream-json',
        '--verbose',
        '--include-partial-messages',
        '--system-prompt-file', this.systemPromptFile,
        // Nessuno strumento di Claude Code (file, terminale...): solo quelli del plugin.
        '--tools', '',
        '--strict-mcp-config',
        '--max-turns', '10',
      ];
      if (mcpConfigFile) args.push('--mcp-config', mcpConfigFile);
      if (model && model !== 'default') args.push('--model', model);
      if (this.sessionId) args.push('--resume', this.sessionId);
      // Messo per ultimo perche' accetta piu' valori di seguito.
      if (mcpConfigFile && allowedTools && allowedTools.length) args.push('--allowedTools', ...allowedTools);

      // Senza queste variabili Claude Code usa il login dell'abbonamento e non una chiave API.
      const env = { ...process.env };
      delete env.ANTHROPIC_API_KEY;
      delete env.ANTHROPIC_AUTH_TOKEN;

      const isCmd = /\.(cmd|bat)$/i.test(exe);
      let child;
      try {
        child = isCmd
          ? spawn(quoteForCmd(exe), args.map(quoteForCmd), { cwd: this.workspaceDir, env, shell: true, windowsHide: true })
          : spawn(exe, args, { cwd: this.workspaceDir, env, windowsHide: true });
      } catch (e) {
        reject(new Error(`Impossibile avviare Claude Code: ${e.message}`));
        return;
      }
      this.child = child;
      this.stopped = false;

      let out = '';
      let deltasThisMessage = false;
      let usedModel = null;
      let result = null;
      let errorKind = null;
      let stderr = '';
      // Tra un messaggio e l'altro (prima e dopo l'uso di uno strumento) va una riga vuota.
      const separate = () => {
        if (out && !out.endsWith('\n')) {
          out += '\n\n';
          onDelta('\n\n');
        }
      };

      const reader = lineReader((line) => {
        let ev;
        try {
          ev = JSON.parse(line);
        } catch (_) {
          return;
        }
        if (ev.type === 'system' && ev.subtype === 'init') {
          if (ev.session_id) this.sessionId = ev.session_id;
          if (ev.model) usedModel = ev.model;
        } else if (ev.type === 'stream_event' && ev.event) {
          const e = ev.event;
          if (e.type === 'message_start') deltasThisMessage = false;
          if (e.type === 'content_block_delta' && e.delta && e.delta.type === 'text_delta') {
            if (!deltasThisMessage) separate();
            deltasThisMessage = true;
            out += e.delta.text;
            onDelta(e.delta.text);
          }
        } else if (ev.type === 'assistant' && ev.message) {
          if (ev.error) errorKind = ev.error;
          // Se lo streaming parziale non e' arrivato, usa il messaggio completo.
          if (!deltasThisMessage && !ev.error && Array.isArray(ev.message.content)) {
            const t = ev.message.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
            if (t) {
              separate();
              out += t;
              onDelta(t);
            }
          }
          deltasThisMessage = false;
        } else if (ev.type === 'result') {
          result = ev;
          if (ev.session_id) this.sessionId = ev.session_id;
        }
      });

      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (c) => reader.push(c));
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (c) => { stderr = (stderr + c).slice(-4000); });

      child.on('error', (e) => {
        this.child = null;
        if (e.code === 'ENOENT') {
          reject(new Error('Non trovo Claude Code. Installalo da https://code.claude.com oppure indica il percorso di claude.exe nelle impostazioni.'));
        } else {
          reject(new Error(`Errore di Claude Code: ${e.message}`));
        }
      });

      child.on('close', (code) => {
        reader.end();
        this.child = null;
        if (this.stopped) {
          resolve({ text: out, stopped: true, model: usedModel });
          return;
        }
        if (result && result.is_error) {
          reject(new Error(friendlyError(result.result, errorKind)));
          return;
        }
        if (!result && code !== 0) {
          reject(new Error(friendlyError(stderr, errorKind) || `Claude Code e' uscito con codice ${code}`));
          return;
        }
        resolve({
          text: out,
          stopped: false,
          model: usedModel,
          estimatedCostUsd: result ? result.total_cost_usd : null,
        });
      });

      // Il messaggio passa da stdin: niente problemi di virgolette o di lunghezza della riga di comando.
      child.stdin.on('error', () => {});
      child.stdin.end(text, 'utf8');
    });
  }
}

module.exports = { SubscriptionEngine, SUBSCRIPTION_MODELS, findClaude };
