import { Router } from "express";
import {
  getBotStatus,
  getAuditLogs,
  getLatestScreenshot,
  startBot,
  stopBot,
  restartBot,
} from "../services/bot";

const router = Router();

router.get("/bot/status", (_req, res) => {
  res.json(getBotStatus());
});

router.get("/bot/logs", (req, res) => {
  const limit = Math.min(parseInt(String(req.query["limit"] ?? "100"), 10), 200);
  res.json(getAuditLogs().slice(0, limit));
});

router.get("/bot/screenshot", (_req, res) => {
  const shot = getLatestScreenshot();
  if (!shot) {
    res.status(404).json({ error: "No screenshot available yet" });
    return;
  }
  res.json({ screenshot: shot });
});

router.post("/bot/start", async (_req, res) => {
  startBot().catch(() => {});
  res.json({ ok: true, message: "Bot starting" });
});

router.post("/bot/stop", async (_req, res) => {
  await stopBot();
  res.json({ ok: true, message: "Bot stopped" });
});

router.post("/bot/restart", async (_req, res) => {
  restartBot().catch(() => {});
  res.json({ ok: true, message: "Bot restarting" });
});

export default router;
