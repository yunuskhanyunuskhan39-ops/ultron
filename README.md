# ULTRON — Personal Voice AI Assistant

A futuristic dark-crimson personal voice AI assistant built with **Next.js (App Router)**, **TypeScript**, and **Vanilla CSS**. Features a live audio-reactive glowing core, `"Hey Ultron"` wake-phrase detection, push-to-talk, Gemini tool calling, ElevenLabs TTS voice synthesis, YouTube/Calendar/Stock tools, and persistent long-term memory.

## Features

- **Animated Glowing Core**: High-DPI `<canvas>` obsidian & crimson core that breathes in standby, expands while listening, accelerates while thinking, and pulses in real time to Web Audio API output amplitude when speaking.
- **Voice Input**: Continuous `"Hey Ultron"` wake phrase (Web Speech API, toggleable) + Push-to-Talk button (or `Space` key when not typing) + text command bar.
- **Gemini Brain + Tool Calling**: Uses `GEMINI_KEY` with multi-step function calling (`gemini-2.5-flash` by default, configurable via `GEMINI_MODEL`). When unconfigured, a clearly labeled **Demo Router** lets you test every tool flow immediately.
- **ElevenLabs Voice Output**: Proxies `POST /api/tts` with `ELEVENLABS_KEY` and `VOICE_ID` (`audio/mpeg`). Automatically falls back to browser `speechSynthesis` if keys aren't set.
- **Integrated Tools**:
  - **YouTube Data API v3** (`YOUTUBE_API_KEY`, `YOUTUBE_CHANNEL_ID`): Channel stats, recent uploads, latest comments, and upload ideas.
  - **Google Calendar** (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`): List upcoming meetings and create new events.
  - **Stock Quote & Short Analysis**: Live quote + sparkline + concise informational summary via Finnhub (`FINNHUB_API_KEY`) or keyless Yahoo Finance fallback *(info only — not financial advice)*.
- **Long-Term Memory**: Stores facts about you and injects them into every chat prompt. Ultron can also autonomously call `save_memory`, `recall_memories`, and `forget_memory` during conversation. Manage facts manually in the **Memory** tab.
  - Local dev: atomic JSON file at `data/memory.json`.
  - Vercel production: set `KV_REST_API_URL` & `KV_REST_API_TOKEN` (Upstash Redis / Vercel KV) for durable persistence; otherwise falls back to `/tmp/ultron-memory.json` (ephemeral).

## Quick Start (Local)

```bash
cd ultron
npm install
cp .env.example .env.local
# Add your keys in .env.local (optional — demo mode works out of the box)
npm run dev
```

Open `http://localhost:3000` in Chrome, Edge, or Safari (recommended for Web Speech API).

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_KEY` | For live AI | Gemini API key (`GEMINI_API_KEY` also accepted) |
| `GEMINI_MODEL` | No | Default: `gemini-2.5-flash` |
| `ELEVENLABS_KEY` | For ElevenLabs | ElevenLabs API key |
| `VOICE_ID` | For ElevenLabs | Target ElevenLabs Voice ID |
| `YOUTUBE_API_KEY` | For live YouTube | YouTube Data API v3 key |
| `YOUTUBE_CHANNEL_ID` | For live YouTube | Your channel ID (`UC...`) |
| `GOOGLE_CLIENT_ID` | For live Calendar | Google OAuth2 client ID |
| `GOOGLE_CLIENT_SECRET` | For live Calendar | Google OAuth2 client secret |
| `GOOGLE_REFRESH_TOKEN` | For live Calendar | Refresh token with `calendar.events` scope |
| `GOOGLE_CALENDAR_ID` | No | Default: `primary` |
| `FINNHUB_API_KEY` | No | Optional stock quote provider (otherwise Yahoo Finance public endpoint) |
| `KV_REST_API_URL` | For Vercel DB | Upstash Redis / Vercel KV REST URL |
| `KV_REST_API_TOKEN` | For Vercel DB | Upstash Redis / Vercel KV REST token |
| `USER_TIMEZONE` | No | Default: `Asia/Kolkata` |

## API Endpoints

- `GET /api/health` — Returns boolean readiness for each integration (never exposes secrets).
- `POST /api/chat` — Gemini tool-calling loop with long-term memory injection.
- `POST /api/tts` — ElevenLabs TTS proxy returning `audio/mpeg` (or `503` with `fallback: true`).
- `GET/POST/PATCH/DELETE /api/memory` — CRUD API for long-term user facts.
- `GET /api/tools/youtube?topic=...` — Channel stats, comments, and upload ideas.
- `GET/POST /api/tools/calendar` — List or create meetings.
- `GET /api/tools/stocks?symbol=NVDA` — Quote, sparkline history, and informational summary.

## Deploy on Vercel

1. Push the `ultron/` directory to a GitHub repository.
2. Import the repository in **Vercel** (Next.js is auto-detected).
3. Add your environment variables under **Settings → Environment Variables**.
4. *(Recommended)* Attach an **Upstash Redis / Vercel KV** database so long-term memory persists across serverless cold starts.
5. Deploy! Click the **System** button in the top bar to confirm every integration shows `LIVE`.

## Note on Browser Permissions

- `"Hey Ultron"` wake word and Push-to-Talk use the browser **Web Speech API** (best in Chrome/Edge; requires HTTPS in production or `localhost` in dev).
- Stock quotes and analysis are strictly **informational only** and not financial advice.
