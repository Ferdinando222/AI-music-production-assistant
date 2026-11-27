'use strict';
// Punto di ingresso caricato da [node.script pa_main.js] dentro il dispositivo Max for Live.
// Avvia il server locale e manda a Max l'indirizzo da aprire in [jweb].
// Si puo' anche lanciare fuori da Live con `node pa_main.js` per provare l'interfaccia nel browser.

const path = require('path');
const { createServer } = require('./lib/server');
const { openInBrowser } = require('./lib/util');

let Max = null;
try {
  Max = require('max-api'); // disponibile solo dentro Max
} catch (_) {
  Max = null;
}

function toMax(...args) {
  if (Max) Max.outlet(...args);
}

function log(msg) {
  if (Max) Max.post(msg);
  else console.log(msg);
}

function status(text) {
  // Parole separate: il commento in Max le mostra senza virgolette.
  toMax('status', ...String(text).split(' '));
}

async function main() {
  status('Avvio…');
  const srv = await createServer({ uiDir: path.join(__dirname, 'ui'), log, onStatus: status });
  toMax('url', srv.url);

  if (Max) {
    Max.addHandler('open_browser', () => openInBrowser(srv.url));
    Max.addHandler('reload', () => toMax('url', srv.url));
  } else {
    console.log(`Producer Assistant in ascolto: ${srv.url}`);
    if (process.argv.includes('--open')) openInBrowser(srv.url);
  }
}

main().catch((e) => {
  log(`Producer Assistant: errore all'avvio: ${e.message}`);
  status(`Errore: ${e.message}`);
});
