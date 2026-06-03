#!/usr/bin/env bash
# ============================================================
#  AFK Bot — Termux Ubuntu Auto-Setup
#  Run this inside NATIVE Termux (NOT inside Ubuntu)
#  Usage: bash termux-ubuntu-setup.sh
# ============================================================
set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
BOLD='\033[1m'
RESET='\033[0m'

log()  { echo -e "${GREEN}[setup]${RESET} $*"; }
step() { echo -e "\n${CYAN}${BOLD}▶ $*${RESET}"; }
warn() { echo -e "${YELLOW}[warn]${RESET} $*"; }
err()  { echo -e "${RED}[error]${RESET} $*"; exit 1; }
ok()   { echo -e "${GREEN}✔ $*${RESET}"; }

# ── Detect we are in native Termux ──────────────────────────
if [ ! -d "/data/data/com.termux" ]; then
  err "This script must be run in native Termux (not inside Ubuntu)."
fi

if command -v proot-distro &>/dev/null && proot-distro list 2>/dev/null | grep -q "ubuntu.*installed"; then
  UBUNTU_ALREADY=1
else
  UBUNTU_ALREADY=0
fi

echo ""
echo -e "${BOLD}${GREEN}╔══════════════════════════════════════════╗${RESET}"
echo -e "${BOLD}${GREEN}║       AFK Bot — Termux Ubuntu Setup      ║${RESET}"
echo -e "${BOLD}${GREEN}╚══════════════════════════════════════════╝${RESET}"
echo ""

# ── Step 1: Update Termux ───────────────────────────────────
step "Updating Termux packages"
pkg update -y 2>&1 | tail -5
pkg upgrade -y 2>&1 | tail -5
ok "Termux updated"

# ── Step 2: Install proot-distro ───────────────────────────
step "Installing proot-distro and dependencies"
pkg install -y proot-distro curl git 2>&1 | tail -5
ok "proot-distro installed"

# ── Step 3: Install Ubuntu ─────────────────────────────────
if [ "$UBUNTU_ALREADY" = "1" ]; then
  warn "Ubuntu already installed — skipping download"
else
  step "Installing Ubuntu (downloading ~150 MB)"
  proot-distro install ubuntu
  ok "Ubuntu installed"
fi

# ── Step 4: Copy project into Ubuntu home ──────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_NAME="$(basename "$SCRIPT_DIR")"

# Ubuntu home lives at:
UBUNTU_HOME="/data/data/com.termux/files/usr/var/lib/proot-distro/installed-rootfs/ubuntu/root"

step "Copying project into Ubuntu home (~/${PROJECT_NAME})"
mkdir -p "$UBUNTU_HOME"
cp -r "$SCRIPT_DIR" "$UBUNTU_HOME/$PROJECT_NAME"
ok "Project copied to Ubuntu home: ~/${PROJECT_NAME}"

# ── Step 5: Write the Ubuntu bootstrap script ──────────────
BOOTSTRAP="$UBUNTU_HOME/setup-ubuntu.sh"
cat > "$BOOTSTRAP" << UBSCRIPT
#!/usr/bin/env bash
set -e
GREEN='\033[0;32m'; CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'
log()  { echo -e "\${GREEN}[ubuntu]\\${RESET} \$*"; }
step() { echo -e "\n\${CYAN}\${BOLD}▶ \$*\${RESET}"; }

step "Updating apt"
apt update -y 2>&1 | tail -3
apt upgrade -y 2>&1 | tail -3

step "Installing Chromium and utilities"
apt install -y curl git nano chromium-browser 2>&1 | tail -5

step "Installing Node.js 20"
curl -fsSL https://deb.nodesource.com/setup_20.x | bash - 2>&1 | tail -5
apt install -y nodejs 2>&1 | tail -3
node -v && npm -v

step "Installing pnpm"
npm install -g pnpm
pnpm -v

step "Installing project dependencies"
cd ~/${PROJECT_NAME}
pnpm install 2>&1 | tail -10

step "Approving build scripts (required for puppeteer-real-browser)"
pnpm approve-builds --yes 2>/dev/null || echo "approve-builds skipped"

# Write .env if missing
if [ ! -f ~/${PROJECT_NAME}/.env ]; then
  if [ -f ~/${PROJECT_NAME}/.env.example ]; then
    cp ~/${PROJECT_NAME}/.env.example ~/${PROJECT_NAME}/.env
    echo ""
    echo -e "\${CYAN}╔══════════════════════════════════════════════════╗\${RESET}"
    echo -e "\${CYAN}║  IMPORTANT: Edit your credentials!               ║\${RESET}"
    echo -e "\${CYAN}║                                                  ║\${RESET}"
    echo -e "\${CYAN}║  nano ~/${PROJECT_NAME}/.env              ║\${RESET}"
    echo -e "\${CYAN}║                                                  ║\${RESET}"
    echo -e "\${CYAN}║  Fill in:                                        ║\${RESET}"
    echo -e "\${CYAN}║    BOT_LOGIN_URL                                 ║\${RESET}"
    echo -e "\${CYAN}║    BOT_TARGET_URL                                ║\${RESET}"
    echo -e "\${CYAN}║    BOT_USERNAME                                  ║\${RESET}"
    echo -e "\${CYAN}║    BOT_PASSWORD                                  ║\${RESET}"
    echo -e "\${CYAN}╚══════════════════════════════════════════════════╝\${RESET}"
  fi
fi

# Add CHROMIUM_PATH to .env
ENVFILE=~/${PROJECT_NAME}/.env
if ! grep -q "^CHROMIUM_PATH" "\$ENVFILE" 2>/dev/null; then
  echo "" >> "\$ENVFILE"
  echo "CHROMIUM_PATH=/usr/bin/chromium-browser" >> "\$ENVFILE"
  log "Set CHROMIUM_PATH=/usr/bin/chromium-browser in .env"
fi

echo ""
echo -e "\${GREEN}╔══════════════════════════════════════════════════╗\${RESET}"
echo -e "\${GREEN}║            Setup complete!                       ║\${RESET}"
echo -e "\${GREEN}╠══════════════════════════════════════════════════╣\${RESET}"
echo -e "\${GREEN}║  1. Edit credentials:                            ║\${RESET}"
echo -e "\${GREEN}║     nano ~/${PROJECT_NAME}/.env            ║\${RESET}"
echo -e "\${GREEN}║                                                  ║\${RESET}"
echo -e "\${GREEN}║  2. Start the bot:                               ║\${RESET}"
echo -e "\${GREEN}║     cd ~/${PROJECT_NAME} && ./start.sh    ║\${RESET}"
echo -e "\${GREEN}║                                                  ║\${RESET}"
echo -e "\${GREEN}║  Dashboard → http://localhost:23183              ║\${RESET}"
echo -e "\${GREEN}╚══════════════════════════════════════════════════╝\${RESET}"
UBSCRIPT

chmod +x "$BOOTSTRAP"

# ── Step 6: Run the Ubuntu bootstrap ──────────────────────
step "Running setup inside Ubuntu (this takes 2–5 min)"
proot-distro login ubuntu -- bash /root/setup-ubuntu.sh

# ── Final message ─────────────────────────────────────────
echo ""
echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════════════╗${RESET}"
echo -e "${GREEN}${BOLD}║         All done! Next steps:                    ║${RESET}"
echo -e "${GREEN}${BOLD}╠══════════════════════════════════════════════════╣${RESET}"
echo -e "${GREEN}${BOLD}║                                                  ║${RESET}"
echo -e "${GREEN}${BOLD}║  Enter Ubuntu:                                   ║${RESET}"
echo -e "${CYAN}  proot-distro login ubuntu${RESET}"
echo -e ""
echo -e "${GREEN}${BOLD}║  Edit credentials:                               ║${RESET}"
echo -e "${CYAN}  nano ~/${PROJECT_NAME}/.env${RESET}"
echo -e ""
echo -e "${GREEN}${BOLD}║  Start the bot:                                  ║${RESET}"
echo -e "${CYAN}  cd ~/${PROJECT_NAME} && ./start.sh${RESET}"
echo -e ""
echo -e "${GREEN}${BOLD}║  Dashboard:  http://localhost:23183              ║${RESET}"
echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════════════╝${RESET}"
echo ""
echo -e "${YELLOW}TIP: Run 'termux-wake-lock' to prevent Android from killing the bot.${RESET}"
echo ""
