import { useEffect, useRef, useState, useCallback } from "react";

interface AuditLog {
  id: string;
  timestamp: string;
  level: "info" | "warn" | "error" | "success";
  message: string;
}

interface BotStatus {
  state: "idle" | "starting" | "logging_in" | "running" | "error";
  uptime: number;
  startedAt: string | null;
  currentUrl: string;
  error: string | null;
  screenshotCount: number;
}

const STATE_COLORS: Record<BotStatus["state"], string> = {
  idle: "text-zinc-400",
  starting: "text-yellow-400",
  logging_in: "text-blue-400",
  running: "text-emerald-400",
  error: "text-red-400",
};

const STATE_BG: Record<BotStatus["state"], string> = {
  idle: "bg-zinc-500/20 border-zinc-500/30",
  starting: "bg-yellow-500/20 border-yellow-500/30",
  logging_in: "bg-blue-500/20 border-blue-500/30",
  running: "bg-emerald-500/20 border-emerald-500/30",
  error: "bg-red-500/20 border-red-500/30",
};

const LOG_COLORS: Record<AuditLog["level"], string> = {
  info: "text-blue-300",
  warn: "text-yellow-300",
  error: "text-red-400",
  success: "text-emerald-400",
};

const LOG_BG: Record<AuditLog["level"], string> = {
  info: "bg-blue-500/5",
  warn: "bg-yellow-500/5",
  error: "bg-red-500/10",
  success: "bg-emerald-500/5",
};

const LOG_PREFIX: Record<AuditLog["level"], string> = {
  info: "INFO ",
  warn: "WARN ",
  error: "ERROR",
  success: " OK  ",
};

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function App() {
  const wsRef = useRef<WebSocket | null>(null);
  const [status, setStatus] = useState<BotStatus>({
    state: "idle",
    uptime: 0,
    startedAt: null,
    currentUrl: "",
    error: null,
    screenshotCount: 0,
  });
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [fps, setFps] = useState(0);
  const fpsCountRef = useRef(0);
  const logsEndRef = useRef<HTMLDivElement>(null);

  const connect = useCallback(() => {
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const wsUrl = `${proto}://${window.location.host}${BASE}/api/ws`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
    };

    ws.onclose = () => {
      setWsConnected(false);
      setTimeout(connect, 3000);
    };

    ws.onerror = () => {
      ws.close();
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "status") {
          setStatus(msg.data);
        } else if (msg.type === "logs") {
          setLogs(msg.data);
        } else if (msg.type === "log") {
          setLogs((prev) => [msg.data, ...prev].slice(0, 200));
        } else if (msg.type === "screenshot") {
          setScreenshot(msg.data);
          if (msg.uptime !== undefined) {
            setStatus((prev) => ({
              ...prev,
              uptime: msg.uptime,
              screenshotCount: msg.screenshotCount ?? prev.screenshotCount,
            }));
          }
          fpsCountRef.current++;
        }
      } catch {}
    };
  }, []);

  useEffect(() => {
    connect();
    const fpsTimer = setInterval(() => {
      setFps(fpsCountRef.current);
      fpsCountRef.current = 0;
    }, 1000);
    return () => {
      wsRef.current?.close();
      clearInterval(fpsTimer);
    };
  }, [connect]);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs.length]);

  const sendCommand = async (action: string) => {
    try {
      await fetch(`${BASE}/api/bot/${action}`, { method: "POST" });
    } catch {}
  };

  return (
    <div className="min-h-screen bg-[hsl(220,13%,9%)] text-[hsl(210,40%,90%)] flex flex-col font-mono">
      {/* Header */}
      <header className="border-b border-[hsl(215,20%,18%)] px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-emerald-400 pulse-dot" />
          <span className="text-emerald-400 font-semibold text-sm tracking-widest uppercase">
            AFK Bot
          </span>
          <span className="text-[hsl(215,20%,45%)] text-xs">/ Dashboard</span>
        </div>

        <div className="flex items-center gap-3">
          {/* WS indicator */}
          <div className="flex items-center gap-1.5">
            <div
              className={`w-1.5 h-1.5 rounded-full ${wsConnected ? "bg-emerald-400 pulse-dot" : "bg-red-500"}`}
            />
            <span className="text-xs text-[hsl(215,20%,50%)]">
              {wsConnected ? "live" : "reconnecting..."}
            </span>
          </div>

          {/* Controls */}
          <button
            onClick={() => sendCommand("start")}
            disabled={status.state === "running" || status.state === "starting" || status.state === "logging_in"}
            className="px-3 py-1 text-xs rounded border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Start
          </button>
          <button
            onClick={() => sendCommand("restart")}
            className="px-3 py-1 text-xs rounded border border-blue-500/40 text-blue-400 hover:bg-blue-500/10 transition-colors"
          >
            Restart
          </button>
          <button
            onClick={() => sendCommand("stop")}
            disabled={status.state === "idle"}
            className="px-3 py-1 text-xs rounded border border-red-500/40 text-red-400 hover:bg-red-500/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Stop
          </button>
        </div>
      </header>

      {/* Status bar */}
      <div className="border-b border-[hsl(215,20%,18%)] px-4 py-2 flex items-center gap-6 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-[hsl(215,20%,50%)]">State</span>
          <span
            className={`px-2 py-0.5 rounded border text-xs font-semibold uppercase tracking-wider ${STATE_BG[status.state]} ${STATE_COLORS[status.state]}`}
          >
            {status.state.replace("_", " ")}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[hsl(215,20%,50%)]">Uptime</span>
          <span className="text-emerald-400 font-semibold tabular-nums">
            {formatUptime(status.uptime)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[hsl(215,20%,50%)]">FPS</span>
          <span className="text-blue-400 tabular-nums">{fps}</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[hsl(215,20%,50%)]">Frames</span>
          <span className="text-[hsl(210,40%,75%)] tabular-nums">
            {status.screenshotCount.toLocaleString()}
          </span>
        </div>

        {status.currentUrl && (
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="text-[hsl(215,20%,50%)] shrink-0">URL</span>
            <span className="text-[hsl(210,40%,70%)] truncate">{status.currentUrl}</span>
          </div>
        )}

        {status.error && (
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="text-red-400 truncate">{status.error}</span>
          </div>
        )}
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Live Preview */}
        <div className="border-b border-[hsl(215,20%,18%)]">
          <div className="px-4 py-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
              <div className="w-1.5 h-1.5 rounded-full bg-yellow-500" />
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span className="text-xs text-[hsl(215,20%,50%)] ml-2">
                Live Preview — 1280 × 1080
              </span>
            </div>
            <span className="text-xs text-[hsl(215,20%,40%)]">
              {status.state === "running" ? "● RECORDING" : "○ IDLE"}
            </span>
          </div>

          <div className="px-4 pb-4">
            <div
              className="screenshot-container w-full rounded-lg overflow-hidden border border-[hsl(215,20%,18%)] relative"
              style={{ maxHeight: "60vh" }}
            >
              {screenshot ? (
                <img
                  src={`data:image/jpeg;base64,${screenshot}`}
                  alt="Live browser view"
                  className="w-full h-full object-contain"
                  style={{ display: "block" }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-[hsl(220,13%,7%)] min-h-[200px]">
                  <div className="text-center">
                    <div className="text-[hsl(215,20%,35%)] text-4xl mb-3">⬛</div>
                    <p className="text-[hsl(215,20%,40%)] text-sm">
                      {status.state === "idle" || status.state === "error"
                        ? "Bot not running"
                        : "Waiting for first screenshot..."}
                    </p>
                    {status.state === "starting" || status.state === "logging_in" ? (
                      <p className="text-yellow-400/70 text-xs mt-1 animate-pulse">
                        {status.state === "logging_in" ? "Logging in..." : "Starting browser..."}
                      </p>
                    ) : null}
                  </div>
                </div>
              )}

              {/* Overlay FPS badge */}
              {screenshot && (
                <div className="absolute top-2 right-2 bg-black/60 border border-emerald-500/30 rounded px-2 py-0.5 text-xs text-emerald-400 font-mono">
                  {fps} fps
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Audit Log */}
        <div className="flex flex-col flex-1 overflow-hidden">
          <div className="px-4 py-2 border-b border-[hsl(215,20%,18%)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[hsl(215,20%,50%)] uppercase tracking-widest">
                Audit Log
              </span>
              <span className="text-xs text-[hsl(215,20%,35%)]">
                ({logs.length} entries)
              </span>
            </div>
            <button
              onClick={() => setLogs([])}
              className="text-xs text-[hsl(215,20%,40%)] hover:text-[hsl(210,40%,70%)] transition-colors"
            >
              Clear
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-2 space-y-1">
            {logs.length === 0 ? (
              <div className="flex items-center justify-center py-8 text-[hsl(215,20%,35%)] text-xs">
                No log entries yet
              </div>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className={`flex items-start gap-3 px-3 py-1.5 rounded text-xs log-enter ${LOG_BG[log.level]}`}
                >
                  <span className="text-[hsl(215,20%,40%)] tabular-nums shrink-0 pt-px">
                    {formatTime(log.timestamp)}
                  </span>
                  <span
                    className={`font-semibold shrink-0 pt-px tracking-wider ${LOG_COLORS[log.level]}`}
                  >
                    {LOG_PREFIX[log.level]}
                  </span>
                  <span className="text-[hsl(210,40%,80%)] break-all leading-relaxed">
                    {log.message}
                  </span>
                </div>
              ))
            )}
            <div ref={logsEndRef} />
          </div>
        </div>
      </div>
    </div>
  );
}
