'use strict';
// Prezzi in dollari per milione di token, dalla pagina prezzi di Anthropic
// (https://platform.claude.com/docs/en/about-claude/pricing), aggiornati a novembre 2026.
// Servono solo per il motore Chiave API. Un modello non in tabella mostra "costo non disponibile".

const TABLE = [
  { re: /^claude-fable-5-2/, input: 8, output: 40 },
  { re: /^claude-mythos-5-2/, input: 8, output: 40 },
  { re: /^claude-opus-5-5/, input: 4, output: 20 },
  { re: /^claude-sonnet-5-5/, input: 2, output: 10 },
  // Haiku 5.5: prezzo piu' basso fino a 100.000 token di prompt, piu' alto oltre.
  { re: /^claude-haiku-5-5/, input: 0.1, output: 0.5, longInput: 0.5, longOutput: 2.5, longThreshold: 100000 },
];

const CACHE_WRITE_FACTOR = 1.25; // scrittura in cache da 5 minuti
const CACHE_READ_FACTOR = 0.1; // lettura dalla cache

function priceFor(model) {
  return TABLE.find((row) => row.re.test(model || '')) || null;
}

// usage: { input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens }
function costUsd(model, usage) {
  const p = priceFor(model);
  if (!p || !usage) return null;
  const inTok = usage.input_tokens || 0;
  const outTok = usage.output_tokens || 0;
  const cw = usage.cache_creation_input_tokens || 0;
  const cr = usage.cache_read_input_tokens || 0;
  const promptTokens = inTok + cw + cr;
  const long = p.longThreshold && promptTokens > p.longThreshold;
  const pin = long ? p.longInput : p.input;
  const pout = long ? p.longOutput : p.output;
  const usd = (inTok * pin + cw * pin * CACHE_WRITE_FACTOR + cr * pin * CACHE_READ_FACTOR + outTok * pout) / 1e6;
  return Math.round(usd * 1e6) / 1e6;
}

module.exports = { costUsd, priceFor };
