'use strict';
// Interfaccia della chat, caricata da [jweb] dentro Live (o da un browser normale).

const token = new URLSearchParams(location.search).get('t') || '';
const $ = (id) => document.getElementById(id);

let state = null;
let busy = false;

// ---------- chiamate al server locale ----------

async function api(path, opts = {}) {
  return fetch(path, {
    ...opts,
    headers: { 'x-pa-token': token, 'content-type': 'application/json', ...(opts.headers || {}) },
  });
}

async function getJson(path) {
  const r = await api(path);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}

async function postJson(path, body) {
  const r = await api(path, { method: 'POST', body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}

// ---------- markdown semplice e sicuro (niente HTML dal modello, niente link) ----------

function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function inline(s) {
  let h = esc(s);
  h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  h = h.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  return h;
}

function md(src) {
  const lines = src.replace(/\r/g, '').split('\n');
  let html = '';
  let list = null;
  let i = 0;
  const closeList = () => {
    if (list) html += `</${list}>`;
    list = null;
  };
  const special = /^(```|#{1,4}\s|\s*[-*]\s|\s*\d+[.)]\s|\s*\|)/;

  while (i < lines.length) {
    const l = lines[i];
    let m;
    if (l.startsWith('```')) {
      closeList();
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      i++;
      html += `<pre><code>${esc(buf.join('\n'))}</code></pre>`;
      continue;
    }
    if ((m = l.match(/^(#{1,4})\s+(.*)$/))) {
      closeList();
      const lvl = Math.min(m[1].length + 2, 6);
      html += `<h${lvl}>${inline(m[2])}</h${lvl}>`;
      i++;
      continue;
    }
    if (l.trim().startsWith('|')) {
      closeList();
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(lines[i++].trim());
      const cells = (r) => r.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const body = rows.filter((r) => !/^\|?\s*:?-{2,}/.test(r));
      html += '<table>';
      body.forEach((r, ri) => {
        const tag = ri === 0 ? 'th' : 'td';
        html += '<tr>' + cells(r).map((c) => `<${tag}>${inline(c)}</${tag}>`).join('') + '</tr>';
      });
      html += '</table>';
      continue;
    }
    if ((m = l.match(/^\s*[-*]\s+(.*)$/))) {
      if (list !== 'ul') { closeList(); html += '<ul>'; list = 'ul'; }
      html += `<li>${inline(m[1])}</li>`;
      i++;
      continue;
    }
    if ((m = l.match(/^\s*\d+[.)]\s+(.*)$/))) {
      if (list !== 'ol') { closeList(); html += '<ol>'; list = 'ol'; }
      html += `<li>${inline(m[1])}</li>`;
      i++;
      continue;
    }
    if (!l.trim()) {
      closeList();
      i++;
      continue;
    }
    closeList();
    const para = [l];
    i++;
    while (i < lines.length && lines[i].trim() && !special.test(lines[i])) para.push(lines[i++]);
    html += `<p>${para.map(inline).join('<br>')}</p>`;
  }
  closeList();
  return html;
}

// ---------- messaggi ----------

function scrollDown() {
  const m = $('messages');
  m.scrollTop = m.scrollHeight;
}

function addMsg(role, text) {
  $('welcome')?.remove();
  const el = document.createElement('div');
  el.className = `msg ${role}`;
  if (role === 'user') el.textContent = text;
  else {
    el.innerHTML = '<div class="toollog"></div><div class="body"></div><div class="proposals"></div>';
    el.querySelector('.body').innerHTML = md(text);
  }
  $('messages').append(el);
  scrollDown();
  return el;
}

function addTools(el, rawText, info) {
  const tools = document.createElement('div');
  tools.className = 'tools';
  const copy = document.createElement('button');
  copy.className = 'ghost';
  copy.textContent = 'Copia';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(rawText);
      copy.textContent = 'Copiato';
    } catch (_) {
      copy.textContent = 'Copia non riuscita';
    }
    setTimeout(() => { copy.textContent = 'Copia'; }, 1500);
  });
  tools.append(copy);
  if (info) {
    const span = document.createElement('span');
    span.textContent = info;
    tools.append(span);
  }
  el.append(tools);
}

function money(usd) {
  if (typeof usd !== 'number') return '';
  return usd < 0.01 ? `$${usd.toFixed(4)}` : `$${usd.toFixed(3)}`;
}

function setBusy(b) {
  busy = b;
  $('send').disabled = b;
  $('stop').hidden = !b;
}

function notice(text) {
  const n = $('notice');
  n.textContent = text || '';
  n.hidden = !text;
}

function updateMeta(extra) {
  if (!state) return;
  const parts = [];
  if (state.engine === 'subscription') parts.push('Incluso nel tuo abbonamento (conta nei limiti del piano)');
  else parts.push(`Costo sessione: ${money(state.sessionCostUsd || 0)}`);
  if (extra) parts.push(extra);
  $('meta').textContent = parts.join(' · ');
}

async function send() {
  const text = $('input').value.trim();
  if (!text || busy) return;
  $('input').value = '';
  notice('');
  addMsg('user', text);
  const el = addMsg('assistant', '');
  el.classList.add('streaming');
  const body = el.querySelector('.body');
  let acc = '';
  let pending = false;
  const render = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      body.innerHTML = md(acc);
      scrollDown();
    });
  };

  setBusy(true);
  try {
    const res = await api('/api/chat', { method: 'POST', body: JSON.stringify({ text }) });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || res.statusText);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        const ev = JSON.parse(line);
        if (ev.t === 'delta') {
          acc += ev.text;
          render();
        } else if (ev.t === 'tool') {
          const row = document.createElement('div');
          row.textContent = ev.label;
          el.querySelector('.toollog').append(row);
          scrollDown();
        } else if (ev.t === 'live') {
          setLive(ev);
        } else if (ev.t === 'proposal') {
          renderProposal(el.querySelector('.proposals'), ev.proposal);
          scrollDown();
        } else if (ev.t === 'done') {
          body.innerHTML = md(acc || (ev.stopped ? '_Risposta interrotta._' : ''));
          let info = ev.model || '';
          if (ev.stopped) info += ' · interrotta';
          if (typeof ev.costUsd === 'number') info += ` · ${money(ev.costUsd)}`;
          addTools(el, acc, info);
          if (typeof ev.sessionCostUsd === 'number') state.sessionCostUsd = ev.sessionCostUsd;
        } else if (ev.t === 'error') {
          throw new Error(ev.message);
        }
      }
    }
  } catch (e) {
    const err = document.createElement('p');
    err.className = 'error';
    err.textContent = e.message;
    if (!acc) body.innerHTML = '';
    body.append(err);
  } finally {
    el.classList.remove('streaming');
    setBusy(false);
    updateMeta();
    scrollDown();
    $('input').focus();
  }
}

// ---------- proposte di modifica (anteprima, Applica, Scarta) ----------

function resultText(r) {
  if (r.ok) return r.detail ? `✓ ${r.detail}` : '✓';
  if (r.skipped) return '– non eseguita';
  return `✗ ${r.error}`;
}

function renderProposal(host, p) {
  let card = document.querySelector(`.proposal[data-id="${p.id}"]`);
  if (!card) {
    card = document.createElement('div');
    card.className = 'proposal';
    card.dataset.id = p.id;
    host.append(card);
  }
  card.innerHTML = '';
  card.dataset.status = p.status;

  const title = document.createElement('div');
  title.className = 'ptitle';
  title.textContent = `Modifiche proposte${p.summary ? `: ${p.summary}` : ''}`;
  const list = document.createElement('ol');
  for (const it of p.items) {
    const li = document.createElement('li');
    if (it.danger) li.classList.add('danger');
    li.textContent = it.text;
    if (it.result) {
      const r = document.createElement('span');
      r.className = `res ${it.result.ok ? 'ok' : it.result.skipped ? 'skip' : 'ko'}`;
      r.textContent = resultText(it.result);
      li.append(' ', r);
    }
    list.append(li);
  }
  card.append(title, list);

  if (p.status === 'pending' && p.saveHint) {
    const h = document.createElement('p');
    h.className = 'hint';
    h.textContent = 'Consiglio: salva il set (Ctrl+S) prima di applicare.';
    card.append(h);
  }

  const row = document.createElement('div');
  row.className = 'row';
  if (p.status === 'pending') {
    const apply = document.createElement('button');
    apply.textContent = 'Applica';
    const discard = document.createElement('button');
    discard.className = 'ghost';
    discard.textContent = 'Scarta';
    apply.addEventListener('click', () => decide(p, 'apply', [apply, discard]));
    discard.addEventListener('click', () => decide(p, 'discard', [apply, discard]));
    row.append(apply, discard);
  }
  const status = document.createElement('span');
  status.className = 'pstatus';
  const ok = p.items.filter((it) => it.result && it.result.ok).length;
  status.textContent = {
    pending: 'Niente cambia finché non premi Applica.',
    applying: 'Applico…',
    applied: 'Applicate. Per annullare usa Ctrl+Z in Live.',
    partial: `Applicate ${ok} di ${p.items.length}: le altre non sono state eseguite.`,
    discarded: 'Scartata: il set non è cambiato.',
  }[p.status] || '';
  row.append(status);
  card.append(row);
}

async function decide(p, action, buttons) {
  buttons.forEach((b) => { b.disabled = true; });
  const card = document.querySelector(`.proposal[data-id="${p.id}"] .pstatus`);
  if (card) card.textContent = action === 'apply' ? 'Applico…' : 'Scarto…';
  try {
    const r = await postJson(`/api/proposal/${action}`, { id: p.id });
    renderProposal(null, r.proposal);
    if (action === 'apply') refreshLive();
  } catch (e) {
    notice(e.message);
    buttons.forEach((b) => { b.disabled = false; });
    if (card) card.textContent = '';
  }
}

// ---------- collegamento con Live ----------

function setLive(st) {
  const el = $('liveStatus');
  if (!state || !state.useProject) {
    el.className = 'live';
    el.textContent = 'Progetto non usato';
    el.title = '';
    return;
  }
  el.className = `live ${st.connected ? 'on' : 'off'}`;
  el.textContent = st.connected ? `Live: ${st.headline}` : 'Live non collegato';
  el.title = st.connected ? '' : (st.error || '');
}

async function refreshLive() {
  if (!state || !state.useProject) return setLive({});
  $('liveStatus').textContent = 'Live: controllo…';
  try {
    setLive(await getJson('/api/live'));
  } catch (e) {
    setLive({ connected: false, error: e.message });
  }
}

// ---------- impostazioni e selettori ----------

function fillSelect(sel, items, current) {
  sel.innerHTML = '';
  for (const it of items) {
    const o = document.createElement('option');
    o.value = it.id;
    o.textContent = it.label;
    sel.append(o);
  }
  sel.value = current;
}

async function loadModels() {
  const current = state.models[state.engine];
  let list = [];
  try {
    const r = await getJson(`/api/models?engine=${state.engine}`);
    list = r.models || [];
    if (r.error) notice(r.error);
  } catch (e) {
    notice(e.message);
  }
  if (!list.some((m) => m.id === current)) list.unshift({ id: current, label: current });
  fillSelect($('model'), list, current);
}

function renderSettings() {
  $('claudePath').value = state.claudePath || '';
  $('claudeHint').textContent = state.claudePath
    ? ''
    : `Trovato: ${state.claudeDetected}. Serve aver fatto il login una volta (in un terminale: claude, poi /login).`;
  $('apiKey').value = '';
  $('apiKeyHint').textContent = state.hasApiKey
    ? (state.apiKeyFromEnv ? 'Uso la chiave della variabile ANTHROPIC_API_KEY.' : 'Chiave salvata. Scrivine una nuova per sostituirla.')
    : 'Nessuna chiave salvata. Si crea nella Claude Console; si paga a consumo, a parte rispetto all\'abbonamento.';
}

async function applySettings(patch) {
  state = await postJson('/api/settings', patch);
  updateMeta();
  return state;
}

async function init() {
  try {
    state = await getJson('/api/state');
  } catch (e) {
    notice(`Non riesco a collegarmi al plugin: ${e.message}. Riapri la finestra dal dispositivo in Live.`);
    return;
  }
  fillSelect($('mode'), Object.entries(state.modes).map(([id, label]) => ({ id, label })), state.mode);
  $('engine').value = state.engine;
  $('useProject').checked = state.useProject;
  await loadModels();
  renderSettings();
  updateMeta();
  refreshLive();

  $('useProject').addEventListener('change', async (e) => {
    try {
      await applySettings({ useProject: e.target.checked });
      refreshLive();
    } catch (er) {
      notice(er.message);
    }
  });
  $('liveRefresh').addEventListener('click', refreshLive);

  $('mode').addEventListener('change', (e) => applySettings({ mode: e.target.value }).catch((er) => notice(er.message)));
  $('engine').addEventListener('change', async (e) => {
    notice('');
    try {
      await applySettings({ engine: e.target.value });
      await loadModels();
      if (state.engine === 'api' && !state.hasApiKey) {
        notice('Per il motore Chiave API inserisci la chiave nelle Impostazioni.');
        $('settings').hidden = false;
      }
    } catch (er) {
      notice(er.message);
    }
  });
  $('model').addEventListener('change', (e) => applySettings({ model: e.target.value }).catch((er) => notice(er.message)));

  $('settingsBtn').addEventListener('click', () => { $('settings').hidden = !$('settings').hidden; });
  $('closeSettings').addEventListener('click', () => { $('settings').hidden = true; });
  $('saveSettings').addEventListener('click', async () => {
    const patch = { claudePath: $('claudePath').value };
    if ($('apiKey').value.trim()) patch.apiKey = $('apiKey').value;
    try {
      await applySettings(patch);
      renderSettings();
      if (state.engine === 'api') await loadModels();
      notice('Impostazioni salvate.');
    } catch (er) {
      notice(er.message);
    }
  });
  $('removeKey').addEventListener('click', async () => {
    try {
      await applySettings({ apiKey: '' });
      renderSettings();
      notice('Chiave rimossa.');
    } catch (er) {
      notice(er.message);
    }
  });

  $('newChat').addEventListener('click', async () => {
    if (busy) return;
    state = await postJson('/api/reset');
    $('messages').innerHTML = '';
    notice('');
    updateMeta('Nuova conversazione');
  });

  $('send').addEventListener('click', send);
  $('stop').addEventListener('click', () => postJson('/api/stop').catch(() => {}));
  $('input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    }
  });
  $('input').focus();
}

init();
