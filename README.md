<<<<<<< HEAD
# Producer Assistant

Un assistente di produzione musicale che vive dentro Ableton Live come dispositivo Max for Live e usa Claude di Anthropic per aiutarti con arrangiamento, scrittura MIDI, sound design e mix.

*English summary: a Max for Live device that opens a chat with Claude inside Ableton Live. It runs on your own Claude subscription (through Claude Code) or on your own Anthropic API key, and you can pick the model per message. Phase 2 of 6: it reads your Live set (tracks, clips, notes, devices, parameters) but does not change it yet.*

> Progetto indipendente, non affiliato ad Anthropic o ad Ableton. "Claude" e "Ableton Live" sono marchi dei rispettivi proprietari.

## Stato

Fase 2 di 6: la chat dentro Live legge il progetto aperto (tracce, clip, note, dispositivi, parametri, locator) ma non lo modifica ancora.

| Fase | Contenuto | Stato |
| --- | --- | --- |
| 1 | Chat dentro Live, due motori, scelta del modello | da provare in Live |
| 2 | Lettura del progetto (tracce, clip, note, dispositivi, marker) | da provare in Live |
| 3 | Azioni sul set con anteprima e Applica | da fare |
| 4 | Mix: misure audio dal Master e consigli | da fare |
| 5 | Sound design sui dispositivi di Live | da fare |
| 6 | Rifinitura e pacchetto da installare | da fare |

## Requisiti

- Ableton Live 12.2 o successivo con Max for Live (Suite, oppure Standard con l'add-on). Da Live 12.2 il Max incluso è Max 9.
- Lo script [AbletonMCP](https://github.com/ahujasid/ableton-mcp) scelto come Control Surface in Live (Preferenze → Link, Tempo & MIDI, Input e Output su None). Il plugin lo usa come ponte per leggere il progetto: senza, la chat funziona ma non vede il set.
- Almeno uno dei due motori:
  - **Abbonamento**: [Claude Code](https://code.claude.com) installato e collegato al tuo account Claude (Pro, Max, ...). L'uso conta nei limiti del tuo piano.
  - **Chiave API**: una chiave della [Claude Console](https://platform.claude.com), pagata a consumo.

Ogni persona usa il proprio account Claude o la propria chiave. Il plugin non chiede e non salva password: per il motore Abbonamento usa il Claude Code che hai installato e collegato tu.

## Installazione

1. Scarica il repository e tieni intera la cartella `device`: il file `.amxd` usa gli script che ha accanto.
2. Solo per il motore Abbonamento, la prima volta apri un terminale, scrivi `claude` e fai `/login` con il tuo account.
3. In Live trascina `device/Producer Assistant.amxd` sulla traccia Master. Il suono passa senza modifiche.
4. Premi **Apri assistente**. Se la finestra resta vuota, usa **Apri nel browser**.

## Uso

- **Usa il progetto**: a ogni messaggio Claude riceve il riassunto del set (solo se è cambiato) e, quando serve, legge note e parametri con gli strumenti di lettura. Accanto vedi se Live è collegato.
- **Modalità**: Arrangiamento, Scrittura MIDI, Sound design, Mix, Consigli. Cambia il tipo di aiuto che ricevi.
- **Motore**: Abbonamento (Claude Code) o Chiave API.
- **Modello**: con l'abbonamento Opus, Sonnet, Haiku o Fable (se il piano lo include); con la chiave API l'elenco arriva dall'API.
- **Impostazioni**: percorso di Claude Code (di solito lo trova da solo) e chiave API. Restano in un file nella tua cartella utente, mai nel set di Live:
  - Windows: `%APPDATA%\ProducerAssistant\config.json`
  - macOS: `~/Library/Application Support/ProducerAssistant/config.json`

Con il motore Chiave API ogni risposta mostra il costo stimato e la finestra il totale della sessione.

## Come funziona

```
Live ── dispositivo Max for Live ── node.script (pa_main.js)
                                       ├─ server locale 127.0.0.1 ── jweb (la chat)
                                       ├─ motore Abbonamento: claude -p (Claude Code) ── strumenti via MCP (/mcp)
                                       ├─ motore Chiave API: API di Anthropic ── strumenti via tool use
                                       └─ ponte con Live: script AbletonMCP sulla porta 9877
```

Gli strumenti di lettura sono gli stessi per i due motori: riassunto del progetto, note di una clip in Session o in Arrangement, parametri di un dispositivo.

Il server ascolta solo su 127.0.0.1 e rifiuta le richieste senza il token generato a ogni avvio, così nessun sito web può usare il plugin. Nessuna dipendenza npm: basta il Node.js incluso in Max.

## Sviluppo

```bash
node tests/smoke.test.js          # prova i due motori con un finto Live, un finto Claude Code e una finta API
node device/pa_main.js --open     # apre la chat nel browser, senza Live
python3 tools/build_device.py     # rigenera device/Producer Assistant.amxd dal patch in codice
```

## Problemi noti

- Il dispositivo si avvia solo con il motore audio di Live acceso.
- Il motore Abbonamento avvia Claude Code a ogni messaggio, quindi la risposta parte qualche secondo dopo rispetto all'API.

## Licenza

[MIT](LICENSE)
=======
# Claude-Ableton-Assistant
An AI assistant for music production
>>>>>>> df1097cf9cf046905438b9461e7a2aae447c2b3d
