#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# ──────────────────────────────────────────────
# AFK Bot  —  start.sh
# Usage:
#   ./start.sh          start both server + dashboard
#   ./start.sh server   start API server only
#   ./start.sh dash     start dashboard only
#   ./start.sh stop     kill all bot processes
# ──────────────────────────────────────────────

MODE="${1:-all}"
PIDFILE="$SCRIPT_DIR/.bot.pids"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
RESET='\033[0m'

log()  { echo -e "${GREEN}[start.sh]${RESET} $*"; }
warn() { echo -e "${YELLOW}[start.sh]${RESET} $*"; }
err()  { echo -e "${RED}[start.sh]${RESET} $*"; }

# ── Check .env ──────────────────────────────────
if [ ! -f "$SCRIPT_DIR/.env" ]; then
  warn ".env not found — copying from .env.example"
  if [ -f "$SCRIPT_DIR/.env.example" ]; then
    cp "$SCRIPT_DIR/.env.example" "$SCRIPT_DIR/.env"
    warn "Edit .env and fill in BOT_LOGIN_URL, BOT_TARGET_URL, BOT_USERNAME, BOT_PASSWORD"
  else
    err ".env.example not found either — please create .env manually"
  fi
fi

# ── Termux: ensure pnpm approve-builds has run ──
if command -v termux-info &>/dev/null || [ -d "/data/data/com.termux" ]; then
  log "Termux detected"
  # Approve build scripts for sleep (puppeteer-real-browser dep)
  pnpm approve-builds --yes 2>/dev/null || true
fi

# ── Stop helper ─────────────────────────────────
stop_all() {
  if [ -f "$PIDFILE" ]; then
    log "Stopping running processes..."
    while IFS= read -r pid; do
      if kill -0 "$pid" 2>/dev/null; then
        kill "$pid" 2>/dev/null && log "  Killed PID $pid"
      fi
    done < "$PIDFILE"
    rm -f "$PIDFILE"
  else
    warn "No PID file found — nothing to stop"
  fi
}

if [ "$MODE" = "stop" ]; then
  stop_all
  exit 0
fi

# ── Install deps if needed ───────────────────────
if [ ! -d "$SCRIPT_DIR/node_modules" ] || [ ! -d "$SCRIPT_DIR/artifacts/api-server/node_modules" ]; then
  log "Installing dependencies..."
  pnpm install
fi

# ── Start server ─────────────────────────────────
start_server() {
  log "Starting API server..."
  pnpm --filter @workspace/api-server run dev >> "$SCRIPT_DIR/server.log" 2>&1 &
  SERVER_PID=$!
  echo "$SERVER_PID" >> "$PIDFILE"
  log "  API server PID: $SERVER_PID  (logs → server.log)"
}

# ── Start dashboard ──────────────────────────────
start_dash() {
  log "Starting dashboard..."
  pnpm --filter @workspace/dashboard run dev >> "$SCRIPT_DIR/dashboard.log" 2>&1 &
  DASH_PID=$!
  echo "$DASH_PID" >> "$PIDFILE"
  log "  Dashboard PID: $DASH_PID  (logs → dashboard.log)"
}

rm -f "$PIDFILE"

case "$MODE" in
  server) start_server ;;
  dash)   start_dash   ;;
  *)      start_server; sleep 3; start_dash ;;
esac

echo ""
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo -e "${GREEN}  AFK Bot is running!${RESET}"
echo ""
echo -e "  Dashboard  →  ${CYAN}http://localhost:23183/${RESET}"
echo -e "  API        →  ${CYAN}http://localhost:8080/api/healthz${RESET}"
echo ""
echo -e "  Logs:  tail -f server.log dashboard.log"
echo -e "  Stop:  ./start.sh stop"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo ""

wait
