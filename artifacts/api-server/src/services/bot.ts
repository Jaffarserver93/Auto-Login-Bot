import { logger } from "../lib/logger";
import { WebSocketServer, WebSocket } from "ws";
import http from "http";

export interface AuditLog {
  id: string;
  timestamp: string;
  level: "info" | "warn" | "error" | "success";
  message: string;
}

export interface BotStatus {
  state: "idle" | "starting" | "logging_in" | "running" | "error";
  uptime: number;
  startedAt: string | null;
  currentUrl: string;
  error: string | null;
  screenshotCount: number;
}

let browser: any = null;
let page: any = null;
let wss: WebSocketServer | null = null;
let screenshotInterval: ReturnType<typeof setInterval> | null = null;
let statusCheckInterval: ReturnType<typeof setInterval> | null = null;

let botState: BotStatus = {
  state: "idle",
  uptime: 0,
  startedAt: null,
  currentUrl: "",
  error: null,
  screenshotCount: 0,
};

const auditLogs: AuditLog[] = [];
const MAX_LOGS = 200;

let latestScreenshot: string | null = null;
let startTimestamp: number | null = null;

function addLog(level: AuditLog["level"], message: string) {
  const entry: AuditLog = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    level,
    message,
  };
  auditLogs.unshift(entry);
  if (auditLogs.length > MAX_LOGS) auditLogs.pop();
  logger.info({ level, message }, "bot audit");

  broadcastToClients({ type: "log", data: entry });
}

function broadcastToClients(payload: object) {
  if (!wss) return;
  const msg = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  });
}

function updateState(patch: Partial<BotStatus>) {
  botState = { ...botState, ...patch };
  if (startTimestamp) {
    botState.uptime = Math.floor((Date.now() - startTimestamp) / 1000);
  }
  broadcastToClients({ type: "status", data: botState });
}

export function attachWebSocketServer(server: http.Server) {
  wss = new WebSocketServer({ server, path: "/api/ws" });

  wss.on("connection", (ws) => {
    addLog("info", "Dashboard client connected");

    ws.send(JSON.stringify({ type: "status", data: botState }));

    ws.send(JSON.stringify({ type: "logs", data: auditLogs }));

    if (latestScreenshot) {
      ws.send(JSON.stringify({ type: "screenshot", data: latestScreenshot }));
    }

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.action === "restart") {
          addLog("info", "Restart requested via dashboard");
          restartBot();
        }
      } catch {}
    });

    ws.on("close", () => {
      addLog("info", "Dashboard client disconnected");
    });
  });

  logger.info("WebSocket server attached at /api/ws");
}

async function takeScreenshot() {
  if (!page || botState.state !== "running") return;
  try {
    const buf = await page.screenshot({
      type: "jpeg",
      quality: 60,
      encoding: "base64",
    });
    latestScreenshot = buf as string;
    botState.screenshotCount++;
    if (startTimestamp) {
      botState.uptime = Math.floor((Date.now() - startTimestamp) / 1000);
    }
    broadcastToClients({
      type: "screenshot",
      data: latestScreenshot,
      uptime: botState.uptime,
      screenshotCount: botState.screenshotCount,
    });
  } catch (err: any) {
    addLog("error", `Screenshot failed: ${err.message}`);
  }
}

async function startBot() {
  const loginUrl = process.env["BOT_LOGIN_URL"];
  const targetUrl = process.env["BOT_TARGET_URL"];
  const username = process.env["BOT_USERNAME"];
  const password = process.env["BOT_PASSWORD"];
  const usernameSelector = process.env["BOT_USERNAME_SELECTOR"] ?? "input[name='username'], input[type='email'], input[name='email'], #username";
  const passwordSelector = process.env["BOT_PASSWORD_SELECTOR"] ?? "input[name='password'], input[type='password'], #password";
  const submitSelector = process.env["BOT_SUBMIT_SELECTOR"] ?? "button[type='submit'], input[type='submit'], button:contains('Login'), button:contains('Sign in')";
  const chromiumPath = process.env["CHROMIUM_PATH"] ??
    "/data/data/com.termux/files/usr/bin/chromium-browser";

  if (!loginUrl || !targetUrl || !username || !password) {
    const missing = [
      !loginUrl && "BOT_LOGIN_URL",
      !targetUrl && "BOT_TARGET_URL",
      !username && "BOT_USERNAME",
      !password && "BOT_PASSWORD",
    ].filter(Boolean).join(", ");
    const errMsg = `Missing required env vars: ${missing}`;
    addLog("error", errMsg);
    updateState({ state: "error", error: errMsg });
    return;
  }

  updateState({ state: "starting", error: null });
  addLog("info", "Starting browser...");

  try {
    const { connect } = await import("puppeteer-real-browser");

    const { browser: b, page: p } = await connect({
      headless: false,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--window-size=1280,1080",
      ],
      customConfig: {
        chromePath: chromiumPath,
      },
      turnstile: true,
      connectOption: {
        defaultViewport: {
          width: 1280,
          height: 1080,
        },
      },
    });

    browser = b;
    page = p;

    await page.setViewport({ width: 1280, height: 1080 });

    addLog("info", `Navigating to login page: ${loginUrl}`);
    updateState({ state: "logging_in" });

    await page.goto(loginUrl, { waitUntil: "networkidle2", timeout: 30000 });
    addLog("success", "Login page loaded");

    await page.waitForSelector(usernameSelector.split(",")[0].trim(), {
      timeout: 10000,
    }).catch(() => {
      addLog("warn", "Username selector not found with primary, trying alternatives");
    });

    const usernameSelectors = usernameSelector.split(",").map((s) => s.trim());
    for (const sel of usernameSelectors) {
      const found = await page.$(sel);
      if (found) {
        await found.click({ clickCount: 3 });
        await found.type(username, { delay: 50 });
        addLog("info", `Typed username into: ${sel}`);
        break;
      }
    }

    const passwordSelectors = passwordSelector.split(",").map((s) => s.trim());
    for (const sel of passwordSelectors) {
      const found = await page.$(sel);
      if (found) {
        await found.click({ clickCount: 3 });
        await found.type(password, { delay: 50 });
        addLog("info", `Typed password into: ${sel}`);
        break;
      }
    }

    await new Promise((r) => setTimeout(r, 500));

    const submitSelectors = submitSelector.split(",").map((s) => s.trim());
    for (const sel of submitSelectors) {
      const found = await page.$(sel);
      if (found) {
        await found.click();
        addLog("info", `Clicked submit: ${sel}`);
        break;
      }
    }

    addLog("info", "Login submitted, waiting for navigation...");

    await page.waitForNavigation({ waitUntil: "networkidle2", timeout: 15000 }).catch(() => {
      addLog("warn", "Navigation timeout after login (may be SPA)");
    });

    const currentUrl = page.url();
    addLog("success", `Logged in — now at: ${currentUrl}`);

    if (targetUrl && currentUrl !== targetUrl) {
      addLog("info", `Navigating to target: ${targetUrl}`);
      await page.goto(targetUrl, { waitUntil: "networkidle2", timeout: 30000 });
      addLog("success", `Arrived at target: ${page.url()}`);
    }

    startTimestamp = Date.now();
    updateState({
      state: "running",
      startedAt: new Date().toISOString(),
      currentUrl: page.url(),
    });

    if (screenshotInterval) clearInterval(screenshotInterval);
    screenshotInterval = setInterval(async () => {
      await takeScreenshot();
      if (page) {
        try {
          const url = page.url();
          if (url !== botState.currentUrl) {
            addLog("info", `URL changed: ${url}`);
            updateState({ currentUrl: url });
          }
        } catch {}
      }
    }, 1000);

    if (statusCheckInterval) clearInterval(statusCheckInterval);
    statusCheckInterval = setInterval(() => {
      if (startTimestamp) {
        botState.uptime = Math.floor((Date.now() - startTimestamp) / 1000);
      }
      broadcastToClients({ type: "status", data: botState });
    }, 5000);

  } catch (err: any) {
    const errMsg = err.message ?? String(err);
    addLog("error", `Bot error: ${errMsg}`);
    updateState({ state: "error", error: errMsg });
    await stopBot();
  }
}

async function stopBot() {
  if (screenshotInterval) {
    clearInterval(screenshotInterval);
    screenshotInterval = null;
  }
  if (statusCheckInterval) {
    clearInterval(statusCheckInterval);
    statusCheckInterval = null;
  }
  if (browser) {
    try {
      await browser.close();
    } catch {}
    browser = null;
    page = null;
  }
  startTimestamp = null;
}

async function restartBot() {
  addLog("info", "Restarting bot...");
  updateState({ state: "idle", error: null });
  await stopBot();
  await startBot();
}

export function getBotStatus(): BotStatus {
  if (startTimestamp) {
    botState.uptime = Math.floor((Date.now() - startTimestamp) / 1000);
  }
  return botState;
}

export function getAuditLogs(): AuditLog[] {
  return auditLogs;
}

export function getLatestScreenshot(): string | null {
  return latestScreenshot;
}

export { startBot, stopBot, restartBot };
