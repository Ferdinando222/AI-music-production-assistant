'use strict';
// Trasforma i dati di Live in testo compatto per Claude: poche righe leggibili invece del JSON
// completo, per risparmiare token. I dettagli (note, parametri) si leggono con gli strumenti.

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const MAX_LINES = 220;

// Convenzione di Ableton: la nota MIDI 60 e' C3.
function pitchName(p) {
  return `${NOTE_NAMES[((p % 12) + 12) % 12]}${Math.floor(p / 12) - 2}`;
}

function beatsPerBar(session) {
  const num = (session && session.signature_numerator) || 4;
  const den = (session && session.signature_denominator) || 4;
  return num * (4 / den);
}

function num(v, digits = 2) {
  return Number(v.toFixed(digits)).toString();
}

// Posizione in battute nel formato di Live: battuta.movimento (1.1 = inizio).
function barPos(beats, bpb) {
  const bar = Math.floor(beats / bpb) + 1;
  const beat = beats - (bar - 1) * bpb + 1;
  return Number.isInteger(beat) ? `${bar}.${beat}` : `${bar}.${num(beat)}`;
}

function bars(beats, bpb) {
  const b = beats / bpb;
  return `${num(b)} ${b === 1 ? 'battuta' : 'battute'}`;
}

function clipKind(c) {
  return c.is_midi_clip ? 'MIDI' : c.is_audio_clip ? 'audio' : '';
}

function summarize(snap) {
  const s = snap.session || {};
  const bpb = beatsPerBar(s);
  const lines = [];
  lines.push(`Tempo ${num(s.tempo || 0)} BPM, metro ${s.signature_numerator || 4}/${s.signature_denominator || 4}, lunghezza del brano ${bars(s.song_length || 0, bpb)}.`);
  lines.push(`Riproduzione: ${s.is_playing ? 'in corso' : 'ferma'}${s.loop ? `, loop da ${barPos(s.loop_start || 0, bpb)} per ${bars(s.loop_length || 0, bpb)}` : ''}.`);

  const cues = snap.cue_points || [];
  if (cues.length) {
    lines.push(`Locator: ${cues.map((c) => `"${c.name || 'senza nome'}" a ${barPos(c.time, bpb)}`).join('; ')}.`);
  }

  const scenes = (snap.scenes || []).filter((sc) => sc.name);
  if (scenes.length) lines.push(`Scene con nome: ${scenes.map((sc) => `${sc.index}: "${sc.name}"`).join('; ')}.`);

  const tracks = snap.tracks || [];
  lines.push('');
  lines.push(`Tracce (${tracks.length}; l'indice parte da 0):`);
  for (const t of tracks) {
    const flags = [t.mute && 'muta', t.solo && 'solo', t.arm && 'in registrazione'].filter(Boolean);
    const sends = (t.sends || []).filter((x) => x.value > 0.001).map((x) => `${x.name} ${num(x.value)}`);
    lines.push(`${t.index}. "${t.name}" ${t.is_midi_track ? 'MIDI' : 'audio'} · volume ${num(t.volume)} · pan ${num(t.panning)}${sends.length ? ` · mandate ${sends.join(', ')}` : ''}${flags.length ? ` · ${flags.join(', ')}` : ''}`);
    const devs = t.devices || [];
    lines.push(`   dispositivi: ${devs.length ? devs.map((d) => `[${d.index}] ${d.name}${d.class_name && d.class_name !== d.name ? ` (${d.class_name})` : ''}`).join(', ') : 'nessuno'}`);
    const clips = (t.clip_slots || []).filter((cs) => cs.has_clip && cs.clip);
    if (clips.length) {
      lines.push(`   clip in Session: ${clips.map((cs) => `slot ${cs.index} "${cs.clip.name}" ${clipKind(cs.clip)} ${bars(cs.clip.length, bpb)}${cs.clip.note_count != null ? `, ${cs.clip.note_count} note` : ''}`).join('; ')}`);
    }
    const arr = t.arrangement_clips || [];
    if (arr.length) {
      lines.push(`   clip in Arrangement: ${arr.map((c, i) => `[${i}] "${c.name}" da ${barPos(c.start_time, bpb)} a ${barPos(c.end_time, bpb)}`).join('; ')}`);
    }
  }

  const ret = snap.return_tracks || [];
  if (ret.length) {
    lines.push('');
    lines.push(`Tracce return: ${ret.map((r) => `"${r.name}" (${(r.devices || []).map((d) => d.name).join(', ') || 'vuota'})`).join('; ')}.`);
  }
  const master = snap.master_track || {};
  const md = (master.devices || []).map((d) => d.name);
  lines.push(`Master: volume ${num(master.volume || 0)}, dispositivi: ${md.length ? md.join(', ') : 'nessuno'}.`);

  if (lines.length > MAX_LINES) {
    const cut = lines.length - MAX_LINES;
    return lines.slice(0, MAX_LINES).join('\n') + `\n(altre ${cut} righe non mostrate: chiedi i dettagli di una traccia con gli strumenti)`;
  }
  return lines.join('\n');
}

// Riga breve per l'indicatore nell'interfaccia.
function headline(snap) {
  const s = snap.session || {};
  const n = (snap.tracks || []).length;
  return `${n} ${n === 1 ? 'traccia' : 'tracce'} · ${num(s.tempo || 0)} BPM · ${s.signature_numerator || 4}/${s.signature_denominator || 4}`;
}

function formatNotes(info, bpb, where) {
  const notes = (info.notes || []).slice().sort((a, b) => a.start_time - b.start_time || a.pitch - b.pitch);
  const head = `Clip "${info.clip_name || info.name || ''}" ${where}, lunghezza ${bars(info.length || 0, bpb)}, ${notes.length} note.`;
  if (!notes.length) return head;
  const limit = 600;
  const rows = notes.slice(0, limit).map((n) =>
    `${pitchName(n.pitch)} (${n.pitch}) | ${barPos(n.start_time, bpb)} (beat ${num(n.start_time, 3)}) | ${num(n.duration, 3)} | ${Math.round(n.velocity)}${n.mute ? ' | muta' : ''}`);
  return [
    head,
    'Formato: nota (MIDI) | posizione battuta.movimento (beat dall\'inizio della clip) | durata in beat | velocity',
    ...rows,
    notes.length > limit ? `(altre ${notes.length - limit} note non mostrate)` : '',
  ].filter(Boolean).join('\n');
}

function formatDevice(info) {
  const d = info.device || {};
  const params = d.parameters || [];
  const head = `Dispositivo [${d.index}] "${d.name}" (${d.class_name}) sulla traccia ${info.track_index}, ${params.length} parametri.`;
  const limit = 250;
  const rows = params.slice(0, limit).map((p) =>
    `[${p.index}] ${p.name} = ${p.value_string != null ? p.value_string : num(p.value, 3)} (valore ${num(p.value, 3)}, da ${num(p.min, 3)} a ${num(p.max, 3)})${p.is_enabled === false ? ' · disattivato' : ''}`);
  const chains = (d.chains || []).map((c) => `catena "${c.name}": ${(c.devices || []).map((x) => x.name).join(', ')}`);
  return [head, ...rows, params.length > limit ? `(altri ${params.length - limit} parametri)` : '', ...chains].filter(Boolean).join('\n');
}

module.exports = { summarize, headline, formatNotes, formatDevice, beatsPerBar, pitchName, barPos };
