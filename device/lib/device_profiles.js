'use strict';
// Schede di sound design per i dispositivi di Live. Claude le riceve insieme ai parametri
// letti con get_device_parameters: spiegano come e' fatto il dispositivo e come tradurre
// richieste come "piu' scuro" in interventi concreti. I nomi esatti dei parametri sono
// sempre quelli letti da Live, non quelli scritti qui.

const GENERIC_SYNTH = `Regole generali di sound design (valgono per qualsiasi synth):
- Piu' scuro: abbassa la frequenza del filtro passa-basso (parametri con Filter, Freq, Cutoff); riduci la quantita' di inviluppo o di LFO sul filtro; usa forme d'onda con meno armoniche (sinusoide, triangolo).
- Piu' brillante: alza il cutoff, un po' di risonanza, forme d'onda ricche (dente di sega, quadra) o un po' di rumore.
- Piu' caldo: cutoff medio-basso, poca risonanza, leggera saturazione o drive, detune leggero.
- Piu' aggressivo: piu' risonanza e drive, inviluppo del filtro ampio e veloce, unison o detune.
- Attacco morbido: alza l'attack dell'inviluppo di ampiezza (30–200 ms per un pad, 5–20 ms per togliere il click).
- Pluck o piu' corto: attack a 0, decay 100–400 ms, sustain basso, release breve; inviluppo simile sul filtro.
- Piu' largo: unison o detune, spread stereo, chorus; controlla la compatibilita' mono (correlazione nelle misure).
- Piu' movimento: LFO lento sul cutoff o sulla posizione della wavetable, oppure un inviluppo che cicla.
- Basso piu' solido: sub oscillatore o oscillatore un'ottava sotto, voce mono o legato, filtro che non taglia sotto 100 Hz.
- Meno fango: sulle parti che non sono il basso, taglio sotto 100–200 Hz o meno energia tra 200 e 400 Hz.
Metodo: leggi i parametri, scegli da 2 a 5 interventi che contano, scrivili con set_parameter usando "display" con l'unita' (es. "800 Hz", "120 ms", "35 %", "-6 dB") e spiega in una riga cosa cambia ognuno.`;

const PROFILES = [
  {
    id: 'wavetable',
    match: /^InstrumentVector$|^Wavetable$/i,
    title: 'Wavetable',
    text: `Wavetable: due oscillatori wavetable (Osc 1, Osc 2) e un sub oscillatore, due filtri, tre inviluppi (Amp, Env 2, Env 3), due LFO, matrice di modulazione, Unison.
- Il timbro di base dipende dalla wavetable scelta e dalla posizione al suo interno (parametri "Pos" degli oscillatori): spostarla cambia le armoniche. Gli effetti dell'oscillatore (FM, Classic, Modern) aggiungono armoniche o sporcano il suono.
- Due filtri con frequenza, risonanza, tipo e circuito; routing seriale, parallelo o split. Per scurire si agisce di solito sulla frequenza del filtro 1.
- Amp Attack, Decay, Sustain, Release danno la forma dell'ampiezza.
- Unison (modalita' Classic, Shimmer, Noise, Phase Sync, Position Spread, Random Note) con numero di voci e quantita': allarga e ispessisce.
- Movimento: posizione della wavetable modulata da un LFO lento o da Env 2.
- Peso nei bassi: livello e ottava del sub oscillatore.`,
  },
  {
    id: 'drift',
    match: /^Drift$/i,
    title: 'Drift',
    text: `Drift: synth sottrattivo con due oscillatori (Osc 1 con varie forme e un controllo Shape, Osc 2), rumore, un filtro (passa-basso a 12 o 24 dB, o passa-alto) con risonanza, due inviluppi (Env 1 per l'ampiezza, Env 2 che puo' anche ciclare), LFO, matrice di modulazione, parametro Drift per l'instabilita' analogica, modalita' di voce Poly, Mono, Stereo, Unison.
- Caldo e vintage: Drift piu' alto, passa-basso a 12 dB, poca risonanza.
- Pad: attack lungo, Env 2 in ciclo o LFO lento sul cutoff, voce Stereo o Unison.
- Basso: voce Mono, Osc 2 un'ottava sotto, filtro chiuso con inviluppo veloce.`,
  },
  {
    id: 'operator',
    match: /^Operator$/i,
    title: 'Operator',
    text: `Operator: sintesi FM con quattro oscillatori (A, B, C, D) collegati secondo uno di 11 algoritmi, piu' filtro, LFO e inviluppo di pitch. Ogni oscillatore ha forma d'onda, rapporto di frequenza (Coarse e Fine), livello e inviluppo.
- Quando un oscillatore ne modula un altro, il livello del modulatore decide la brillantezza: piu' livello, piu' armoniche. Rapporti interi danno suoni armonici, rapporti non interi suoni metallici o a campana.
- Piu' morbido: abbassa i livelli dei modulatori o accorcia il loro inviluppo. Piu' aggressivo o metallico: alza livello e feedback.
- Basso FM: portante a rapporto 1, modulatore a 1 o 2 con decay breve. Campane ed electric piano: rapporti alti o non interi e decay lunghi.`,
  },
  {
    id: 'simpler',
    match: /^OriginalSimpler$|^Simpler$|^MultiSampler$|^Sampler$/i,
    title: 'Simpler / Sampler',
    text: `Simpler suona un campione in modalita' Classic (sulla tastiera, con loop), One-Shot (il campione intero a ogni nota) o Slicing (a fette). Parametri principali: inizio e lunghezza del campione, loop, warp, trasposizione (Transpose, Detune), filtro con inviluppo, inviluppo di ampiezza, LFO. Sampler aggiunge zone, piu' modulazioni e piu' oscillatori di modulazione.
- Piu' corto e punchy: in One-Shot riduci il fade out, in Classic accorcia decay e release; sposta l'inizio del campione per eliminare un attacco lento.
- Piu' scuro: passa-basso del filtro; attacco piu' morbido con l'attack dell'inviluppo.
- Intonazione: Transpose in semitoni, Detune in cent.`,
  },
  {
    id: 'analog',
    match: /^UltraAnalog$|^Analog$/i,
    title: 'Analog',
    text: `Analog: modello di synth analogico con due oscillatori, generatore di rumore, due filtri e due amplificatori (ognuno con il suo inviluppo) e due LFO. Forme d'onda con larghezza d'impulso e detune; filtri di vari tipi con drive.
- Il secondo oscillatore leggermente stonato rispetto al primo ispessisce il suono; il drive dei filtri lo scalda.`,
  },
  {
    id: 'serum',
    match: /serum/i,
    title: 'Serum (Xfer Records)',
    plugin: true,
    text: `Serum e' un plugin: da Live arrivano solo i parametri configurati nel pannello del dispositivo (Configure Mode).
- Serum 1: due oscillatori wavetable (A e B), sub oscillatore, rumore, un filtro, 4 inviluppi (Env 1 e' l'ampiezza), 4 LFO, 4 macro, matrice di modulazione, catena di effetti.
- Serum 2: tre oscillatori principali (A, B, C) di tipo Wavetable, Sample, Multisample, Granular o Spectral, sub e rumore, due filtri in serie o in parallelo, mixer con livello, pan e routing per ogni sorgente, 4 inviluppi, fino a 10 LFO, 8 macro, due warp insieme per oscillatore, effetti con routing, arpeggiatore e clip sequencer.
Nomi tipici dei parametri come li vede Live (usa sempre quelli letti, possono cambiare tra le versioni): "A WTPos" (posizione nella wavetable), "A Warp", "A UniDet" e "A UniBlend" (detune e blend dell'unison), "A Vol", "A Octave", "A Fine", "Sub Osc Level", "Noise Level", "Fil Cutoff", "Fil Reso", "Fil Driv", "Env1 Atk", "Env1 Dec", "Env1 Sus", "Env1 Rel", "Macro 1".
Interventi tipici:
- Piu' scuro: abbassa il cutoff del filtro. Molti preset collegano il filtro a una macro: se c'e', muovi la macro. Anche la posizione nella wavetable cambia la brillantezza, ma dipende dalla tabella: proponila come prova da ascoltare.
- Piu' largo e pieno: detune dell'unison basso-medio e blend tra meta' e tre quarti; il numero di voci spesso non e' esposto a Live.
- Basso: sub oscillatore acceso un'ottava sotto, passa-basso con un po' di drive; evita unison largo sulle frequenze basse (problemi di fase in mono).
- Pluck: Env 1 con attack a 0, decay 200–400 ms, sustain basso; un inviluppo sul cutoff va assegnato dentro Serum.
- Piu' aggressivo: drive del filtro, warp sull'oscillatore (FM, Sync, Bend), distorsione negli effetti.
- Movimento: LFO sulla posizione della wavetable o sul cutoff. Le assegnazioni dei modulatori non si vedono da Live: se servono, spiega all'utente come farle in Serum.
Limiti: la wavetable scelta, la matrice di modulazione e i parametri non configurati non arrivano a Live; i preset di Serum si cambiano dentro Serum. Serum puo' mostrare i valori in percentuale o da 0 a 1 invece che in Hz o ms: se "display" con l'unita' non funziona, usa value.
Parametri da consigliare all'utente per la configurazione: cutoff, risonanza e drive del filtro; posizione wavetable, warp, detune e blend dell'unison e volume degli oscillatori (A, B, e C in Serum 2); livello del sub e del rumore; attack, decay, sustain e release di Env 1 e Env 2; le macro; il mix di riverbero e delay.`,
  },
  {
    id: 'eq8',
    match: /^Eq8$|^EQ Eight$/i,
    title: 'EQ Eight',
    effect: true,
    text: `EQ Eight: otto bande, ognuna con interruttore, tipo (low cut, low shelf, bell, notch, high shelf, high cut), frequenza, guadagno e Q. I parametri sono numerati per banda (es. "1 Frequency A", "1 Gain A"); verifica i nomi letti da Live.
- Pulizia: low cut a 30–40 Hz sulle parti che non sono basso o kick.
- Fango: da -2 a -4 dB tra 200 e 400 Hz con Q intorno a 1.
- Presenza: da +1 a +3 dB tra 2 e 5 kHz. Aria: shelf di +2 dB sopra 10 kHz.
- Meglio tagliare che alzare; interventi stretti (Q alto) solo per risonanze precise.`,
  },
  {
    id: 'compressor',
    match: /^Compressor2$|^Compressor$/i,
    title: 'Compressor',
    effect: true,
    text: `Compressor: Threshold, Ratio, Attack, Release, Knee, Output (makeup), Dry/Wet; modalita' Peak, RMS ed Expand; sidechain esterno.
- Controllo dinamico: ratio da 2:1 a 4:1, attack 10–30 ms per far passare i transienti, release 50–150 ms, 3–6 dB di riduzione.
- Pumping in sidechain dal kick: ratio alto, attack rapido, release a tempo.
- Parallel: Dry/Wet al 30–50 % con compressione forte.`,
  },
  {
    id: 'glue',
    match: /^GlueCompressor$|^Glue Compressor$/i,
    title: 'Glue Compressor',
    effect: true,
    text: `Glue Compressor: Threshold, Ratio (2, 4, 10), Attack, Release (anche Auto), Makeup, Range, Dry/Wet, Soft Clip.
- Colla su gruppi o master: ratio 2, attack 10 o 30 ms, release Auto, 1–3 dB di riduzione.`,
  },
  {
    id: 'saturator',
    match: /^Saturator$/i,
    title: 'Saturator',
    effect: true,
    text: `Saturator: Drive, tipo di curva (Analog Clip, Soft Sine, Medium Curve, Hard Curve, Sinoid Fold, Digital Clip, Bass Shaper, Waveshaper), Output, Dry/Wet, sezione Color.
- Calore: Drive basso con Analog Clip o Soft Sine, Dry/Wet parziale; abbassa l'Output di quanto alzi il Drive.
- Basso che si sente anche su casse piccole: un po' di saturazione aggiunge armoniche sopra la fondamentale.`,
  },
  {
    id: 'reverb',
    match: /^Reverb$|^Hybrid ?Reverb$/i,
    title: 'Reverb',
    effect: true,
    text: `Reverb e Hybrid Reverb: Pre Delay, Decay, dimensione e diffusione, filtri sull'ingresso o sulle code, Dry/Wet.
- Su una traccia return il Dry/Wet va al 100 %.
- Spazio senza confusione: taglia i bassi della coda sotto 200–300 Hz, pre delay 10–30 ms per staccare la voce dalla coda.
- Pad e ambienti: decay lunghi; batteria: decay brevi.`,
  },
  {
    id: 'delay',
    match: /^Echo$|^Delay$|^SimpleDelay$|^PingPongDelay$|^FilterDelay$/i,
    title: 'Delay / Echo',
    effect: true,
    text: `Delay ed Echo: tempo sincronizzato (1/8, 1/4, puntati, terzine), Feedback, filtri, Dry/Wet. Echo aggiunge modulazione, riverbero e ducking.
- Ripetizioni che non coprono la voce: filtra le ripetizioni (passa-alto e passa-basso) e usa il ducking.
- Larghezza: tempi diversi a sinistra e a destra o modalita' ping pong.`,
  },
  {
    id: 'autofilter',
    match: /^AutoFilter\d*$|^Auto Filter$/i,
    title: 'Auto Filter',
    effect: true,
    text: `Auto Filter: tipo di filtro, Frequency, Resonance, drive, modulazione da inviluppo e da LFO con quantita' e velocita'.
- Filter sweep: Frequency modulata da un LFO lento o con l'automazione su una transizione.
- Effetto "dietro un muro": passa-basso intorno a 300–800 Hz.`,
  },
];

function profileFor(device) {
  const cls = (device && device.class_name) || '';
  const name = (device && device.name) || '';
  return PROFILES.find((p) => p.match.test(cls)) || PROFILES.find((p) => p.match.test(name)) || null;
}

function isInstrument(device, profile) {
  if (profile) return !profile.effect;
  // Per i plugin di terze parti decide il tipo che riporta Live (instrument, audio_effect...).
  const t = String((device && device.type) || '').toLowerCase();
  if (t) return t.includes('instrument');
  return /synth|instrument/i.test((device && device.class_name) || '');
}

// Testo da aggiungere ai parametri letti: scheda del dispositivo e, per gli strumenti, regole generali.
function guideFor(device) {
  const p = profileFor(device);
  const parts = [];
  if (p) parts.push(`Scheda di ${p.title}:\n${p.text}`);
  if (isInstrument(device, p)) parts.push(GENERIC_SYNTH);
  return parts.join('\n\n');
}

// Plugin di terze parti con pochi parametri visibili: Live non li ha configurati, quindi
// Claude non puo' regolarli finche' l'utente non li aggiunge in Configure Mode.
const FEW_PARAMS = 8;

function isPlugin(device) {
  return /PluginDevice/i.test((device && device.class_name) || '') || Boolean((profileFor(device) || {}).plugin);
}

function pluginNote(device, paramCount) {
  if (!isPlugin(device) || paramCount >= FEW_PARAMS) return '';
  const name = (device && device.name) || 'questo plugin';
  return `Attenzione: di ${name} Live mostra solo ${paramCount} ${paramCount === 1 ? 'parametro' : 'parametri'}. I plugin con molti parametri vanno configurati: in Live si apre il pannello del dispositivo (il triangolo sul titolo), si attiva Configure, si muovono nel plugin i controlli da usare, poi clic destro sul titolo e "Save as Default Configuration" per averli in ogni nuova istanza. Live ne mostra al massimo 128. Prima di proporre modifiche, spiega all'utente questi passi e suggerisci quali parametri aggiungere.`;
}

module.exports = { profileFor, guideFor, pluginNote, PROFILES, GENERIC_SYNTH };
