'use strict';
// Converts Live data into compact text for Claude: readable lines instead of full JSON
// to save tokens. Details (notes, parameters) are read with the tools.

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const MAX_LINES = 220;

// Ableton convention: MIDI note 60 is C3.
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

// Position in bars using Live format: bar.beat (1.1 = start).
function barPos(beats, bpb) {
  const bar = Math.floor(beats / bpb) + 1;
  const beat = beats - (bar - 1) * bpb + 1;
  return Number.isInteger(beat) ? `${bar}.${beat}` : `${bar}.${num(beat)}`;
}

function bars(beats, bpb) {
  const b = beats / bpb;
  return `${num(b)} ${b === 1 ? 'bar' : 'bars'}`;
}

function clipKind(c) {
  return c.is_midi_clip ? 'MIDI' : c.is_audio_clip ? 'audio' : '';
}

function summarize(snap) {
  const s = snap.session || {};
  const bpb = beatsPerBar(s);
  const lines = [];
  lines.push(`Tempo ${num(s.tempo || 0)} BPM, meter ${s.signature_numerator || 4}/${s.signature_denominator || 4}, song length ${bars(s.song_length || 0, bpb)}.`);
  lines.push(`Playback: ${s.is_playing ? 'playing' : 'stopped'}${s.loop ? `, loop from ${barPos(s.loop_start || 0, bpb)} for ${bars(s.loop_length || 0, bpb)}` : ''}.`);

  const cues = snap.cue_points || [];
  if (cues.length) {
    lines.push(`Locators: ${cues.map((c) => `"${c.name || 'untitled'}" at ${barPos(c.time, bpb)}`).join('; ')}.`);
  }

  const scenes = (snap.scenes || []).filter((sc) => sc.name);
  if (scenes.length) lines.push(`Named scenes: ${scenes.map((sc) => `${sc.index}: "${sc.name}"`).join('; ')}.`);

  const tracks = snap.tracks || [];
  lines.push('');
  lines.push(`Tracks (${tracks.length}; indexes start at 0):`);
  for (const t of tracks) {
    const flags = [t.mute && 'muted', t.solo && 'solo', t.arm && 'armed'].filter(Boolean);
    const sends = (t.sends || []).filter((x) => x.value > 0.001).map((x) => `${x.name} ${num(x.value)}`);
    lines.push(`${t.index}. "${t.name}" ${t.is_midi_track ? 'MIDI' : 'audio'} · volume ${num(t.volume)} · pan ${num(t.panning)}${sends.length ? ` · sends ${sends.join(', ')}` : ''}${flags.length ? ` · ${flags.join(', ')}` : ''}`);
    const devs = t.devices || [];
    lines.push(`   devices: ${devs.length ? devs.map((d) => `[${d.index}] ${d.name}${d.class_name && d.class_name !== d.name ? ` (${d.class_name})` : ''}`).join(', ') : 'none'}`);
    const clips = (t.clip_slots || []).filter((cs) => cs.has_clip && cs.clip);
    if (clips.length) {
      lines.push(`   Session clips: ${clips.map((cs) => `slot ${cs.index} "${cs.clip.name}" ${clipKind(cs.clip)} ${bars(cs.clip.length, bpb)}${cs.clip.note_count != null ? `, ${cs.clip.note_count} notes` : ''}`).join('; ')}`);
    }
    const arr = t.arrangement_clips || [];
    if (arr.length) {
      lines.push(`   Arrangement clips: ${arr.map((c, i) => `[${i}] "${c.name}" from ${barPos(c.start_time, bpb)} to ${barPos(c.end_time, bpb)}`).join('; ')}`);
    }
  }

  const ret = snap.return_tracks || [];
  if (ret.length) {
    lines.push('');
    lines.push(`Return tracks: ${ret.map((r) => `"${r.name}" (${(r.devices || []).map((d) => d.name).join(', ') || 'empty'})`).join('; ')}.`);
  }
  const master = snap.master_track || {};
  const md = (master.devices || []).map((d) => d.name);
  lines.push(`Master: volume ${num(master.volume || 0)}, devices: ${md.length ? md.join(', ') : 'none'}.`);

  if (lines.length > MAX_LINES) {
    const cut = lines.length - MAX_LINES;
    return lines.slice(0, MAX_LINES).join('\n') + `\n(${cut} additional lines omitted: ask for track details with the tools)`;
  }
  return lines.join('\n');
}

// Riga breve per l'indicatore nell'interfaccia.
function headline(snap) {
  const s = snap.session || {};
  const n = (snap.tracks || []).length;
  return `${n} ${n === 1 ? 'track' : 'tracks'} · ${num(s.tempo || 0)} BPM · ${s.signature_numerator || 4}/${s.signature_denominator || 4}`;
}

function formatNotes(info, bpb, where) {
  const notes = (info.notes || []).slice().sort((a, b) => a.start_time - b.start_time || a.pitch - b.pitch);
  const head = `Clip "${info.clip_name || info.name || ''}" ${where}, length ${bars(info.length || 0, bpb)}, ${notes.length} notes.`;
  if (!notes.length) return head;
  const limit = 600;
  const rows = notes.slice(0, limit).map((n) =>
    `${pitchName(n.pitch)} (${n.pitch}) | ${barPos(n.start_time, bpb)} (beat ${num(n.start_time, 3)}) | ${num(n.duration, 3)} | ${Math.round(n.velocity)}${n.mute ? ' | muted' : ''}`);
  return [
    head,
    'Format: note (MIDI) | bar.beat position (beat from clip start) | duration in beats | velocity',
    ...rows,
    notes.length > limit ? `(${notes.length - limit} additional notes omitted)` : '',
  ].filter(Boolean).join('\n');
}

function formatDevice(info) {
  const d = info.device || {};
  const params = d.parameters || [];
  const head = `Device [${d.index}] "${d.name}" (${d.class_name}) on track ${info.track_index}, ${params.length} ${params.length === 1 ? 'parameter' : 'parameters'}.`;
  const limit = 250;
  const rows = params.slice(0, limit).map((p) =>
    `[${p.index}] ${p.name} = ${p.value_string != null ? p.value_string : num(p.value, 3)} (value ${num(p.value, 3)}, from ${num(p.min, 3)} to ${num(p.max, 3)})${p.is_enabled === false ? ' · disabled' : ''}`);
  const chains = (d.chains || []).map((c) => `chain "${c.name}": ${(c.devices || []).map((x) => x.name).join(', ')}`);
  return [head, ...rows, params.length > limit ? `(${params.length - limit} additional parameters omitted)` : '', ...chains].filter(Boolean).join('\n');
}

module.exports = { summarize, headline, formatNotes, formatDevice, beatsPerBar, pitchName, barPos };
