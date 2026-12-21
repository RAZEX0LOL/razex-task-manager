import "dotenv/config";
import http from "node:http";
import mongoose from "mongoose";
import createApp from "./app.js";
import { getServerConfig } from "./config.js";
import dbConnection from "./utils/connectDB.js";
import { initRealtime } from "./utils/realtime.js";
import validateEnv from "./utils/validateEnv.js";
import { startAutomationWorker } from "./utils/automation.js";
import { startMeetingWorker } from "./utils/meetingWorker.js";

validateEnv();

const config = getServerConfig(process.env);

await dbConnection(config.mongodbUri);

const app = createApp({ allowedOrigins: config.allowedOrigins });
const server = http.createServer(app);
const realtimeServer = initRealtime(server);
const workers = [startAutomationWorker(), startMeetingWorker()];

server.listen(config.port, process.env.HOST || undefined, () => {
  console.log(`Server listening on ${config.port} (REST + websocket)`);
});

let isShuttingDown = false;

const shutdown = (signal) => {
  if (isShuttingDown) return;

  isShuttingDown = true;
  workers.forEach(clearInterval);
  console.log(`${signal} received, shutting down gracefully`);

  realtimeServer.clients.forEach((socket) => {
    socket.close(1001, "Server shutting down");
  });
  realtimeServer.close();

  server.close(async (error) => {
    try {
      await mongoose.disconnect();
    } finally {
      process.exit(error ? 1 : 0);
    }
  });

  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
