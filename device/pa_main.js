'use strict';
// Entry point loaded by [node.script pa_main.js] inside the Max for Live device.
// Starts the local server and sends Max the address to open in [jweb].
// It can also run outside Live with `node pa_main.js` to test the interface in a browser.

const path = require('path');
const { createServer } = require('./lib/server');
const { openInBrowser } = require('./lib/util');
const { MixMeter, kWeighting } = require('./lib/loudness');
const { MaxLive } = require('./lib/max_live');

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

const meter = new MixMeter();
const maxLive = new MaxLive();
let sampleRate = 0;

// Con la frequenza di campionamento di Live si calcolano i coefficienti del filtro K-weighting
// per i biquad~ e la lunghezza dei blocchi da 100 ms per gli average~ del patch.
function configureSampleRate(sr) {
  const fs = Number(sr);
  if (!(fs >= 8000) || fs === sampleRate) return;
  sampleRate = fs;
  const k = kWeighting(fs);
  toMax('kw1', ...k.stage1);
  toMax('kw2', ...k.stage2);
  toMax('win', Math.round(fs * 0.1));
  log(`Producer Assistant: measurements configured for ${fs} Hz`);
}

async function main() {
  status('Starting…');
  const srv = await createServer({
    uiDir: path.join(__dirname, 'ui'),
    log,
    onStatus: status,
    // Finestra della chat sempre in primo piano: [thispatcher] riceve "topmost 0/1".
    onPin: (pinned) => toMax('pin', pinned ? 1 : 0),
    meter,
    maxLive,
  });
  toMax('url', srv.url);

  if (Max) {
    Max.addHandler('open_browser', () => openInBrowser(srv.url));
    Max.addHandler('reload', () => toMax('url', srv.url));
    Max.addHandler('meter', (...values) => meter.push(values));
    Max.addHandler('sr', configureSampleRate);
    Max.addHandler('live_result', (id, ...parts) => maxLive.receive(id, ...parts));
    maxLive.attach((id, cmd, json) => toMax('live', 'req', id, cmd, json));
    toMax('get_sr');
    // Se in Live cambia la frequenza di campionamento, i coefficienti si aggiornano.
    setInterval(() => toMax('get_sr'), 10000);
  } else {
    console.log(`Producer Assistant listening: ${srv.url}`);
    if (process.argv.includes('--open')) openInBrowser(srv.url);
  }
}

main().catch((e) => {
  log(`Producer Assistant: startup error: ${e.message}`);
  status(`Error: ${e.message}`);
});
