
# Neon Familiar Console

Neon Familiar Console is a local-first web app for running and organizing chats with local Ollama models. It provides a cyberpunk-style dashboard with chat sessions, personality profiles, context presets, and prompt tooling, backed by local JSON storage.

No cloud API is required for core usage.

## What This Project Includes

- Express backend (`server/`) with `/api/*` routes and static file hosting.
- Vanilla JS frontend (`public/`) with screens for chat, personalities, presets, sessions, tools, settings, and system status.
- Local JSON persistence for app state and user-created content.

## Prerequisites

1. Node.js 18 or newer
2. npm
3. [Ollama](https://ollama.com/) installed locally
4. At least one model pulled in Ollama (example: `gemma3:latest`)

## Install

```powershell
npm install
```

## Run

```powershell
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

You can also run:

```powershell
npm start
```

## Ollama Requirement

Ollama must be running locally and reachable at `http://localhost:11434` (the app default host).

Common checks:

```powershell
ollama list
Invoke-RestMethod -Uri "http://localhost:11434/api/tags" -Method Get
```

If needed, pull a model first:

```powershell
ollama pull gemma3:latest
```

## Local Data Storage

Runtime/user data is stored in:

- `data/personalities.json`
- `data/context-presets.json`
- `data/sessions.json`
- `data/settings.json`

These files are local-only and are intentionally gitignored to avoid committing personal sessions, personalities, settings, and generated runtime data.

If these files do not exist, they are created automatically at app startup from defaults in `server/config/defaultData.js`.

## Notes For GitHub Publishing

- Do not commit `.env` files or secrets.
- Do not commit local runtime data in `data/*.json`.
- Do not commit dependency folders (`node_modules/`) or build/cache output.
