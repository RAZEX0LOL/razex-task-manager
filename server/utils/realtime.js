import cookie from "cookie";
import jwt from "jsonwebtoken";
import { WebSocketServer } from "ws";
import User from "../models/userModel.js";
import { getPasswordVersion } from "./index.js";

const REALTIME_PATH = "/ws";
const HEARTBEAT_INTERVAL_MS = 30 * 1000;

// userId -> набор соединений: у одного человека может быть открыто
// несколько вкладок.
const connections = new Map();
let wss = null;

const addConnection = (userId, socket) => {
  const sockets = connections.get(userId) || new Set();

  sockets.add(socket);
  connections.set(userId, sockets);
};

const removeConnection = (userId, socket) => {
  const sockets = connections.get(userId);

  if (!sockets) return;

  sockets.delete(socket);

  if (!sockets.size) connections.delete(userId);
};

// Та же кука, что и у REST: отдельного токена для сокета не заводим.
const authenticate = async (request) => {
  const header = request.headers?.cookie;

  if (!header) return null;

  const token = cookie.parse(header).token;

  if (!token) return null;

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select(
      "isActive passwordChangedAt"
    );

    if (!user || !user.isActive) return null;
    if ((decoded.pv ?? 0) !== getPasswordVersion(user.passwordChangedAt)) return null;

    return decoded.userId;
  } catch {
    return null;
  }
};

const initRealtime = (server) => {
  wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", async (request, socket, head) => {
    let pathname;

    try {
      pathname = new URL(
        request.url || "/",
        `http://${request.headers.host || "localhost"}`
      ).pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== REALTIME_PATH) {
      socket.destroy();
      return;
    }

    const userId = await authenticate(request);

    if (!userId) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      ws.userId = userId;
      ws.isAlive = true;
      addConnection(userId, ws);

      ws.on("pong", () => {
        ws.isAlive = true;
      });
      ws.on("close", () => removeConnection(userId, ws));
      ws.on("error", () => removeConnection(userId, ws));

      ws.send(JSON.stringify({ type: "connected" }));
    });
  });

  // Обрываем соединения, которые перестали отвечать (спящие вкладки, разрывы).
  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (!ws.isAlive) {
        ws.terminate();
        return;
      }

      ws.isAlive = false;
      ws.ping();
    });
  }, HEARTBEAT_INTERVAL_MS);

  heartbeat.unref?.();
  wss.on("close", () => clearInterval(heartbeat));

  return wss;
};

// Событие — только сигнал «что-то изменилось»; данные клиент забирает
// обычным запросом, поэтому лишнего в сокет не утекает.
const publishToUsers = (userIds = [], event) => {
  if (!wss || !event?.type) return;

  const payload = JSON.stringify(event);
  const unique = [
    ...new Set(
      userIds
        .map((id) => id?._id?.toString?.() || id?.toString?.())
        .filter(Boolean)
    ),
  ];

  unique.forEach((userId) => {
    connections.get(userId)?.forEach((socket) => {
      if (socket.readyState === socket.OPEN) socket.send(payload);
    });
  });
};

const getRealtimeStats = () => ({
  users: connections.size,
  sockets: wss ? wss.clients.size : 0,
});

export { REALTIME_PATH, getRealtimeStats, initRealtime, publishToUsers };
