'use strict';
// Impostazioni dell'utente: stanno in un file nella cartella utente,
// mai dentro il dispositivo o il set di Live, cosi' la chiave API non viaggia con i progetti.

const fs = require('fs');
const os = require('os');
const path = require('path');

const APP_DIR_NAME = 'ProducerAssistant';

function configDir() {
  if (process.env.PA_CONFIG_DIR) return process.env.PA_CONFIG_DIR;
  if (process.platform === 'win32') {
    const base = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(base, APP_DIR_NAME);
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', APP_DIR_NAME);
  }
  return path.join(os.homedir(), '.config', 'producer-assistant');
}

const DEFAULTS = {
  engine: 'subscription', // 'subscription' (Claude Code + subscription) or 'api'
  models: { subscription: 'sonnet', api: 'claude-sonnet-5-5' },
  mode: 'consigli',
  useProject: true, // send Claude the open Live project state
  pinned: false, // keep chat window on top of Live
  apiKey: '',
  claudePath: '',
  maxTokens: 8192,
};

function file() {
  return path.join(configDir(), 'config.json');
}

function load() {
  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(file(), 'utf8'));
  } catch (_) {
    saved = {};
  }
  const cfg = { ...DEFAULTS, ...saved, models: { ...DEFAULTS.models, ...(saved.models || {}) } };
  if (!cfg.apiKey && process.env.ANTHROPIC_API_KEY) cfg.apiKeyFromEnv = true;
  return cfg;
}

function save(cfg) {
  const dir = configDir();
  fs.mkdirSync(dir, { recursive: true });
  const { apiKeyFromEnv, ...toSave } = cfg;
  fs.writeFileSync(file(), JSON.stringify(toSave, null, 2), { mode: 0o600 });
}

function apiKey(cfg) {
  return cfg.apiKey || process.env.ANTHROPIC_API_KEY || '';
}

// Cartella di lavoro vuota per Claude Code: evita che legga file o CLAUDE.md di altri progetti.
function workspaceDir() {
  const dir = path.join(configDir(), 'workspace');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

module.exports = { load, save, apiKey, configDir, workspaceDir, DEFAULTS };
