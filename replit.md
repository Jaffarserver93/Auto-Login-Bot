# AFK Bot Dashboard

A browser automation bot that auto-logs into a target website and keeps a session alive. The dashboard shows a live 1280×1080 screenshot preview, uptime counter, and real-time audit log — all streamed via WebSocket.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API + bot server (port 8080)
- `pnpm --filter @workspace/dashboard run dev` — run the dashboard frontend
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + ws (WebSocket server)
- Bot: puppeteer-real-browser + Chromium (Termux-compatible)
- Frontend: React + Vite + Tailwind CSS

## Where things live

- `artifacts/api-server/src/services/bot.ts` — Puppeteer bot service (login, screenshot loop, WS broadcast)
- `artifacts/api-server/src/routes/bot.ts` — REST endpoints for bot control
- `artifacts/dashboard/src/App.tsx` — Dashboard UI (WebSocket client, live preview, audit log)
- `.env.example` — All configurable env vars with docs

## Configuration (`.env` file)

Copy `.env.example` to `.env` and fill in:

```
BOT_LOGIN_URL=https://yoursite.com/auth/login
BOT_TARGET_URL=https://yoursite.com/dashboard
BOT_USERNAME=your_email_or_username
BOT_PASSWORD=your_password
```

### Termux setup

```bash
pkg install chromium nodejs
# Then set CHROMIUM_PATH in .env:
CHROMIUM_PATH=/data/data/com.termux/files/usr/bin/chromium-browser
```

## Architecture decisions

- WebSocket at `/api/ws` — screenshots streamed as base64 JPEG at ~1fps, status + logs broadcast on change
- Bot auto-starts on server launch if all 4 env vars are set (`BOT_AUTO_START=false` to disable)
- Screenshots capped at JPEG quality 60 to reduce bandwidth on Termux mobile connections
- puppeteer-real-browser is externalized from esbuild bundle (loaded at runtime)
- Audit log kept in-memory (last 200 entries), broadcast to all connected dashboard clients

## Product

- Auto-login to any site via `/auth/login` using credentials from `.env`
- Live 1280×1080 browser preview streamed to dashboard at 1fps
- Uptime tracker, FPS counter, frame counter
- Start / Stop / Restart controls on the dashboard
- Audit log shows every bot action in real time

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Run `pnpm approve-builds` if pnpm warns about ignored build scripts (needed for `sleep` dep of puppeteer-real-browser)
- On Termux, install Chromium via `pkg install chromium` and set `CHROMIUM_PATH` in `.env`
- The bot runs headless=false inside puppeteer-real-browser but uses a virtual framebuffer — no display needed on Termux

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
