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

const STATE_LABEL: Record<BotStatus["state"], string> = {
  idle: "IDLE",
  starting: "STARTING",
  logging_in: "LOGGING IN",
  running: "RUNNING",
  error: "ERROR",
};

const STATE_DOT: Record<BotStatus["state"], string> = {
  idle: "bg-zinc-500",
  starting: "bg-yellow-400 animate-pulse",
  logging_in: "bg-blue-400 animate-pulse",
  running: "bg-emerald-400",
  error: "bg-red-500",
};

const STATE_TEXT: Record<BotStatus["state"], string> = {
  idle: "text-zinc-400",
  starting: "text-yellow-400",
  logging_in: "text-blue-400",
  running: "text-emerald-400",
  error: "text-red-400",
};

const LOG_LEFT: Record<AuditLog["level"], string> = {
  info: "border-blue-500/50",
  warn: "border-yellow-400/50",
  error: "border-red-500/60",
  success: "border-emerald-500/60",
};

const LOG_ICON: Record<AuditLog["level"], string> = {
  info: "ℹ",
  warn: "⚠",
  error: "✖",
  success: "✔",
};

const LOG_ICON_COLOR: Record<AuditLog["level"], string> = {
  info: "text-blue-400",
  warn: "text-yellow-400",
  error: "text-red-400",
  success: "text-emerald-400",
};

function formatUptime(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour12: false });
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
  const fpsRef = useRef(0);
  const logContainerRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<"preview" | "logs">("preview");

  const connect = useCallback(() => {
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${window.location.host}${BASE}/api/ws`);
    wsRef.current = ws;

    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => { setWsConnected(false); setTimeout(connect, 3000); };
    ws.onerror = () => ws.close();
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === "status") setStatus(msg.data);
        else if (msg.type === "logs") setLogs(msg.data);
        else if (msg.type === "log") setLogs((p) => [msg.data, ...p].slice(0, 200));
        else if (msg.type === "screenshot") {
          setScreenshot(msg.data);
          fpsRef.current++;
          if (msg.uptime !== undefined)
            setStatus((p) => ({ ...p, uptime: msg.uptime, screenshotCount: msg.screenshotCount ?? p.screenshotCount }));
        }
      } catch {}
    };
  }, []);

  useEffect(() => {
    connect();
    const t = setInterval(() => { setFps(fpsRef.current); fpsRef.current = 0; }, 1000);
    return () => { wsRef.current?.close(); clearInterval(t); };
  }, [connect]);

  const cmd = async (action: string) => {
    try { await fetch(`${BASE}/api/bot/${action}`, { method: "POST" }); } catch {}
  };

  const isActive = status.state === "running" || status.state === "starting" || status.state === "logging_in";

  return (
    <div className="min-h-screen bg-[#0d1117] text-[#e6edf3] flex flex-col select-none" style={{ fontFamily: "'JetBrains Mono', 'Fira Code', monospace" }}>

      {/* ── Top bar ────────────────────────────────────────── */}
      <header className="sticky top-0 z-20 bg-[#0d1117]/95 backdrop-blur border-b border-[#30363d] px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`w-2 h-2 rounded-full shrink-0 ${STATE_DOT[status.state]}`} />
          <span className="text-emerald-400 font-bold text-sm tracking-wide">AFK BOT</span>
          <span className={`hidden sm:inline text-[11px] font-semibold tracking-widest px-1.5 py-0.5 rounded ${STATE_TEXT[status.state]}`}>
            {STATE_LABEL[status.state]}
          </span>
        </div>

        {/* Uptime pill */}
        <div className="flex items-center gap-1 bg-[#161b22] border border-[#30363d] rounded-full px-3 py-1">
          <span className="text-[10px] text-[#8b949e]">UP</span>
          <span className="text-emerald-400 text-xs tabular-nums font-semibold">{formatUptime(status.uptime)}</span>
        </div>

        {/* WS dot */}
        <div className="flex items-center gap-1.5">
          <div className={`w-1.5 h-1.5 rounded-full ${wsConnected ? "bg-emerald-400 pulse-dot" : "bg-red-500"}`} />
          <span className="hidden sm:inline text-[10px] text-[#8b949e]">{wsConnected ? "live" : "…"}</span>
        </div>
      </header>

      {/* ── Stats row ──────────────────────────────────────── */}
      <div className="bg-[#161b22] border-b border-[#30363d] px-3 py-2 grid grid-cols-3 gap-2 text-center">
        <div>
          <div className="text-[10px] text-[#8b949e] uppercase tracking-wider">State</div>
          <div className={`text-xs font-bold mt-0.5 ${STATE_TEXT[status.state]}`}>{STATE_LABEL[status.state]}</div>
        </div>
        <div>
          <div className="text-[10px] text-[#8b949e] uppercase tracking-wider">FPS</div>
          <div className="text-xs font-bold mt-0.5 text-blue-400 tabular-nums">{fps}</div>
        </div>
        <div>
          <div className="text-[10px] text-[#8b949e] uppercase tracking-wider">Frames</div>
          <div className="text-xs font-bold mt-0.5 text-[#e6edf3] tabular-nums">{status.screenshotCount.toLocaleString()}</div>
        </div>
      </div>

      {/* ── Tab switcher (mobile) ───────────────────────────── */}
      <div className="flex bg-[#161b22] border-b border-[#30363d]">
        {(["preview", "logs"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-2.5 text-xs font-semibold tracking-wider uppercase transition-colors ${
              tab === t
                ? "text-emerald-400 border-b-2 border-emerald-400 bg-[#0d1117]"
                : "text-[#8b949e] hover:text-[#e6edf3]"
            }`}
          >
            {t === "preview" ? "📸 Preview" : `📋 Log (${logs.length})`}
          </button>
        ))}
      </div>

      {/* ── Content ────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden">

        {/* Preview tab */}
        {tab === "preview" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Screenshot */}
            <div className="flex-1 flex items-center justify-center bg-[#010409] p-2 overflow-hidden">
              {screenshot ? (
                <div className="relative w-full">
                  <img
                    src={`data:image/jpeg;base64,${screenshot}`}
                    alt="Live browser view"
                    className="w-full h-auto rounded-lg border border-[#30363d] block"
                    style={{ maxHeight: "calc(100svh - 260px)", objectFit: "contain" }}
                  />
                  {/* FPS overlay */}
                  <div className="absolute top-2 right-2 bg-black/70 backdrop-blur rounded px-2 py-0.5 text-[10px] text-emerald-400 border border-emerald-500/30">
                    {fps} fps
                  </div>
                  {/* Resolution label */}
                  <div className="absolute bottom-2 left-2 bg-black/70 backdrop-blur rounded px-2 py-0.5 text-[10px] text-[#8b949e]">
                    1280 × 1080
                  </div>
                </div>
              ) : (
                <div className="text-center py-10">
                  <div className="text-5xl mb-3">🖥</div>
                  <p className="text-[#8b949e] text-sm">
                    {isActive ? "Loading first frame..." : "Bot not running"}
                  </p>
                  {isActive && (
                    <p className={`text-xs mt-1 animate-pulse ${STATE_TEXT[status.state]}`}>
                      {STATE_LABEL[status.state]}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* URL bar */}
            {status.currentUrl && (
              <div className="bg-[#161b22] border-t border-[#30363d] px-3 py-1.5 flex items-center gap-2">
                <span className="text-[10px] text-[#8b949e] shrink-0">URL</span>
                <span className="text-[11px] text-[#7d8590] truncate">{status.currentUrl}</span>
              </div>
            )}

            {/* Error bar */}
            {status.error && (
              <div className="bg-red-950/40 border-t border-red-900/40 px-3 py-1.5">
                <p className="text-xs text-red-400 truncate">⚠ {status.error}</p>
              </div>
            )}
          </div>
        )}

        {/* Logs tab */}
        {tab === "logs" && (
          <div className="flex-1 overflow-y-auto" ref={logContainerRef}>
            {logs.length === 0 ? (
              <div className="flex items-center justify-center py-16 text-[#8b949e] text-sm">
                No log entries yet
              </div>
            ) : (
              <div className="divide-y divide-[#21262d]">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className={`flex items-start gap-2.5 px-3 py-2.5 border-l-2 ${LOG_LEFT[log.level]} log-enter`}
                  >
                    <span className={`text-sm shrink-0 mt-px ${LOG_ICON_COLOR[log.level]}`}>{LOG_ICON[log.level]}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-[#e6edf3] break-words leading-relaxed">{log.message}</p>
                      <p className="text-[10px] text-[#8b949e] mt-0.5 tabular-nums">{fmtTime(log.timestamp)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Bottom controls ─────────────────────────────────── */}
      <div className="sticky bottom-0 bg-[#161b22]/95 backdrop-blur border-t border-[#30363d] px-3 py-2.5 grid grid-cols-3 gap-2 safe-area-bottom">
        <button
          onClick={() => cmd("start")}
          disabled={isActive}
          className="flex flex-col items-center gap-1 py-2 rounded-xl border border-emerald-500/40 text-emerald-400 active:bg-emerald-500/20 disabled:opacity-30 disabled:pointer-events-none transition-colors text-xs font-semibold"
        >
          <span className="text-lg leading-none">▶</span>
          Start
        </button>
        <button
          onClick={() => cmd("restart")}
          className="flex flex-col items-center gap-1 py-2 rounded-xl border border-blue-500/40 text-blue-400 active:bg-blue-500/20 transition-colors text-xs font-semibold"
        >
          <span className="text-lg leading-none">↺</span>
          Restart
        </button>
        <button
          onClick={() => cmd("stop")}
          disabled={status.state === "idle"}
          className="flex flex-col items-center gap-1 py-2 rounded-xl border border-red-500/40 text-red-400 active:bg-red-500/20 disabled:opacity-30 disabled:pointer-events-none transition-colors text-xs font-semibold"
        >
          <span className="text-lg leading-none">■</span>
          Stop
        </button>
      </div>
    </div>
  );
}
