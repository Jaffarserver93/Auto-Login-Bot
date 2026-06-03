# Termux Ubuntu — AFK Bot Setup Guide

Run this project on Android using Termux + Ubuntu (proot-distro).  
No root required. Works on any Android 7+ device.

---

## Why Ubuntu inside Termux?

Termux's native Node.js and Chromium packages sometimes conflict with
`puppeteer-real-browser`. Running inside a full Ubuntu proot gives you a proper
Linux distro with standard package paths, which Chromium and Node.js expect.

---

## Step 1 — Install Termux

> ⚠️ **Install from F-Droid, NOT the Google Play Store.**  
> The Play Store version is outdated and won't work.

1. Open this URL in your phone browser:  
   **https://f-droid.org/en/packages/com.termux/**
2. Download and install the APK.
3. Open Termux.

---

## Step 2 — Run the automated setup script

Copy and paste this single command into Termux.  
It will install Ubuntu and set up everything automatically:

```bash
curl -fsSL https://raw.githubusercontent.com/youruser/yourrepo/main/termux-ubuntu-setup.sh | bash
```

**OR**, if you already have the project files on your device:

```bash
bash termux-ubuntu-setup.sh
```

---

## Manual setup (if you prefer step-by-step)

### 2a. Update Termux packages

```bash
pkg update -y && pkg upgrade -y
pkg install -y proot-distro curl git
```

### 2b. Install Ubuntu

```bash
proot-distro install ubuntu
```

This downloads ~150 MB. Takes 2–5 minutes on a good connection.

### 2c. Enter Ubuntu

```bash
proot-distro login ubuntu
```

Your prompt changes to `root@localhost`. You are now inside Ubuntu.

### 2d. Install Node.js 20 + pnpm + Chromium

```bash
apt update -y && apt upgrade -y
apt install -y curl git chromium-browser

# Install Node.js 20 via NodeSource
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

# Install pnpm
npm install -g pnpm

# Verify
node -v && pnpm -v && chromium-browser --version
```

### 2e. Clone or copy the project

**Option A — copy from Termux home:**
```bash
# Back in native Termux (Ctrl+D to exit Ubuntu first):
cp -r ~/afk-bot /data/data/com.termux/files/home/afk-bot

# Then re-enter Ubuntu:
proot-distro login ubuntu
cd ~/afk-bot
```

**Option B — clone from git:**
```bash
git clone https://github.com/youruser/yourrepo.git ~/afk-bot
cd ~/afk-bot
```

### 2f. Configure credentials

```bash
cp .env.example .env
nano .env
```

Fill in:
```
BOT_LOGIN_URL=https://yoursite.com/auth/login
BOT_TARGET_URL=https://yoursite.com/dashboard
BOT_USERNAME=your_email
BOT_PASSWORD=your_password
CHROMIUM_PATH=/usr/bin/chromium-browser
```

Save with **Ctrl+O → Enter → Ctrl+X**.

### 2g. Install dependencies

```bash
pnpm install
pnpm approve-builds   # required for puppeteer-real-browser
```

### 2h. Start the bot

```bash
chmod +x start.sh
./start.sh
```

---

## Accessing the dashboard

After startup the dashboard is available at:

| From | URL |
|------|-----|
| Same device (phone browser) | `http://localhost:23183` |
| Same Wi-Fi network | `http://<PHONE-IP>:23183` |

To find your phone's IP:
```bash
ip addr show | grep 'inet ' | grep -v 127.0.0.1
```

---

## Keep running when Termux is in the background

By default Android kills background apps. To prevent this:

**Option A — Termux Wake Lock (easiest)**
```bash
termux-wake-lock
```
Then minimise the app. The bot keeps running.

**Option B — Notification (persistent)**  
Pull down the Termux notification and tap **Acquire Wakelock**.

**Option C — Run in background with nohup**
```bash
nohup ./start.sh > bot-main.log 2>&1 &
echo $! > .bot-main.pid
```

To stop later:
```bash
kill $(cat .bot-main.pid)
```

---

## Re-entering your session after closing Termux

```bash
# Open Termux → enter Ubuntu → go to project
proot-distro login ubuntu
cd ~/afk-bot
./start.sh
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `chromium-browser: not found` | Run `apt install chromium-browser` inside Ubuntu |
| `EACCES` / permission errors | Run `chmod +x start.sh` and retry |
| Dashboard not loading | Make sure port 23183 isn't blocked: `ss -tlnp \| grep 23183` |
| `pnpm: command not found` | Run `npm install -g pnpm` inside Ubuntu |
| Bot shows ERROR state | Check `.env` values and the Audit Log tab for the exact error |
| Chromium crashes immediately | Add `--no-sandbox --disable-dev-shm-usage` (already in bot config) |
| Android kills Termux | Use `termux-wake-lock` before starting |

---

## Updating the project

```bash
proot-distro login ubuntu
cd ~/afk-bot
git pull
pnpm install
./start.sh
```

---

## Uninstall

```bash
# Remove Ubuntu
proot-distro remove ubuntu

# Remove Termux storage (if needed)
rm -rf ~/.termux
```
