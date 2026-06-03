import http from "http";
import app from "./app";
import { logger } from "./lib/logger";
import { attachWebSocketServer, startBot } from "./services/bot";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = http.createServer(app);

attachWebSocketServer(server);

server.listen(port, () => {
  logger.info({ port }, "Server listening");

  const autoStart = process.env["BOT_AUTO_START"] !== "false";
  if (autoStart) {
    const hasConfig =
      process.env["BOT_LOGIN_URL"] &&
      process.env["BOT_TARGET_URL"] &&
      process.env["BOT_USERNAME"] &&
      process.env["BOT_PASSWORD"];

    if (hasConfig) {
      logger.info("Auto-starting bot...");
      startBot().catch((err: unknown) => {
        logger.error({ err }, "Bot failed to start");
      });
    } else {
      logger.warn(
        "Bot env vars not set (BOT_LOGIN_URL, BOT_TARGET_URL, BOT_USERNAME, BOT_PASSWORD). Bot not started.",
      );
    }
  }
});

server.on("error", (err) => {
  logger.error({ err }, "Server error");
  process.exit(1);
});
