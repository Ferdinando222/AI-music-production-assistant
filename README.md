# Producer Assistant

A music-production assistant that lives inside Ableton Live as a Max for Live device and uses Anthropic Claude to help with arrangement, MIDI writing, sound design, and mixing.

> Independent project, unaffiliated with Anthropic or Ableton. "Claude" and "Ableton Live" are trademarks of their respective owners.

## Status

Phase 2 of 6: the chat inside Live reads the open project (tracks, clips, notes, devices, parameters, and locators) but does not modify it yet.

| Phase | Content | Status |
| --- | --- | --- |
| 1 | Chat inside Live, two engines, model selection | tested in Live |
| 2 | Project reading (tracks, clips, notes, devices, locators) | tested in Live |
| 3 | Set actions with preview and Apply | planned |
| 4 | Mix measurements from the Master and advice | planned |
| 5 | Sound design for Live devices | planned |
| 6 | Refinement and installable package | planned |

## Requirements

- Ableton Live 12.2 or later with Max for Live (Suite, or Standard with the add-on). Starting with Live 12.2, bundled Max is Max 9.
- The [AbletonMCP](https://github.com/ahujasid/ableton-mcp) script configured as a Control Surface in Live (Preferences → Link, Tempo & MIDI, Input and Output set to None). The plugin uses it as a bridge to read the project; without it, chat works but cannot see the set.
- At least one of the two engines:
  - **Subscription**: [Claude Code](https://code.claude.com) installed and connected to your Claude account (Pro, Max, ...). Usage counts toward your plan limits.
  - **API key**: a key from the [Claude Console](https://platform.claude.com), billed on demand.

Each person uses their own Claude account or API key. The plugin does not request or save passwords. The Subscription engine uses the Claude Code installation and login you configure.

## Installation

1. Download the repository and keep the entire `device` folder: the `.amxd` file uses the scripts next to it.
2. For the Subscription engine only, open a terminal the first time, run `claude`, and use `/login` with your account.
3. In Live, drag `device/Producer Assistant.amxd` onto the Master track. Audio passes through unchanged.
4. Click **Open Assistant**. If the window remains empty, use **Open in Browser**.

## Usage

- **Use Project**: for each message, Claude receives a set summary (only when it changes) and, where necessary, reads notes and parameters with the reading tools. The Live connection status appears beside it.
- **Mode**: Arrangement, MIDI Writing, Sound Design, Mix, Advice. This changes the kind of help you receive.
- **Engine**: Subscription (Claude Code) or API Key.
- **Model**: with a subscription, Opus, Sonnet, Haiku, or Fable (if your plan includes it); with an API key, the list comes from the API.
- **Settings**: Claude Code path (usually detected automatically) and API key. These remain in a file in your user folder, never in the Live set:
  - Windows: `%APPDATA%\ProducerAssistant\config.json`
  - macOS: `~/Library/Application Support/ProducerAssistant/config.json`

With the API Key engine, every response shows an estimated cost and the window shows the session total.

## How It Works

```
Live ── Max for Live device ── node.script (pa_main.js)
                              ├─ local server 127.0.0.1 ── jweb (chat)
                              ├─ Subscription engine: claude -p (Claude Code) ── tools via MCP (/mcp)
                              ├─ API Key engine: Anthropic API ── tools via tool use
                              └─ Live bridge: AbletonMCP script on port 9877
```

The reading tools are the same for both engines: project summary, notes from a Session or Arrangement clip, and device parameters.

The server listens only on 127.0.0.1 and rejects requests without the token generated at startup, so no website can use the plugin. There are no npm dependencies: the Node.js included with Max is sufficient.

## Development

```bash
node tests/smoke.test.js          # tests both engines with mock Live, mock Claude Code, and mock API
node device/pa_main.js --open     # opens chat in the browser without Live
python3 tools/build_device.py     # rebuilds device/Producer Assistant.amxd from the code patch
```

## Known Issues

- The device starts only when Live's audio engine is running.
- The Subscription engine launches Claude Code for every message, so the response starts a few seconds later than with the API.

## License

[MIT](LICENSE)
