const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 30 * 1000;

const getSocketUrl = () => {
  const base =
    import.meta.env.VITE_APP_BASE_URL ||
    `${window.location.protocol}//${window.location.hostname}:8800/api`;
  const url = new URL(base, window.location.href);

  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/ws";
  url.search = "";

  return url.toString();
};

// Одно соединение на вкладку: подписчики получают события из общего канала.
const listeners = new Set();
let socket = null;
let attempt = 0;
let reconnectTimer = null;
let stopped = false;

const notify = (event) => {
  listeners.forEach((listener) => {
    try {
      listener(event);
    } catch (error) {
      console.error("Ошибка обработчика realtime-события:", error);
    }
  });
};

const scheduleReconnect = () => {
  if (stopped || reconnectTimer) return;

  // Экспоненциальная пауза, чтобы не долбить сервер при его перезапуске.
  const delay = Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS);

  attempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectRealtime();
  }, delay);
};

export const connectRealtime = () => {
  stopped = false;

  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    return socket;
  }

  try {
    socket = new WebSocket(getSocketUrl());
  } catch (error) {
    console.error("Не удалось открыть websocket:", error);
    scheduleReconnect();
    return null;
  }

  socket.onopen = () => {
    attempt = 0;
  };

  socket.onmessage = (message) => {
    try {
      notify(JSON.parse(message.data));
    } catch {
      // Игнорируем неразобранные сообщения: канал служебный.
    }
  };

  socket.onclose = () => {
    socket = null;
    scheduleReconnect();
  };

  socket.onerror = () => {
    socket?.close();
  };

  return socket;
};

export const disconnectRealtime = () => {
  stopped = true;
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  attempt = 0;
  socket?.close();
  socket = null;
};

export const subscribeToRealtime = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
