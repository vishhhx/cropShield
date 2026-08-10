import { WebSocket, WebSocketServer } from "ws";

const requestClients = new Map();

function addClient(requestId, socket) {
  if (!requestId) return;
  if (!requestClients.has(requestId)) {
    requestClients.set(requestId, new Set());
  }
  requestClients.get(requestId).add(socket);
}

function removeClient(requestId, socket) {
  if (!requestId || !requestClients.has(requestId)) return;
  const clients = requestClients.get(requestId);
  clients.delete(socket);
  if (clients.size === 0) {
    requestClients.delete(requestId);
  }
}

export function initializeRealtime(server) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (socket, request) => {
    const url = new URL(request.url, "http://localhost");
    const requestId = url.searchParams.get("requestId");
    socket.requestId = requestId;
    addClient(requestId, socket);

    socket.send(
      JSON.stringify({
        type: "connected",
        requestId,
        label: "Realtime channel ready",
        progress: 0,
      }),
    );

    socket.on("message", (raw) => {
      try {
        const payload = JSON.parse(raw.toString());
        if (payload?.type === "subscribe" && payload?.requestId) {
          removeClient(socket.requestId, socket);
          socket.requestId = payload.requestId;
          addClient(payload.requestId, socket);
          socket.send(
            JSON.stringify({
              type: "subscribed",
              requestId: payload.requestId,
              label: "Subscribed to analysis updates",
              progress: 0,
            }),
          );
        }
      } catch {
        // Ignore malformed messages from clients.
      }
    });

    socket.on("close", () => removeClient(socket.requestId, socket));
    socket.on("error", () => removeClient(socket.requestId, socket));
  });

  return {
    wss,
  };
}

export function emitAnalysisEvent(requestId, event) {
  if (!requestId || !requestClients.has(requestId)) return;
  const payload = JSON.stringify({
    requestId,
    timestamp: new Date().toISOString(),
    ...event,
  });

  for (const socket of requestClients.get(requestId)) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(payload);
    }
  }
}
