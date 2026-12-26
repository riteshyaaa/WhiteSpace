import { createServer } from "node:http";
import { ClientRealtimeMessageSchema, type BoardShape, type RoomRole } from "@repo/common/type";
import { prisma } from "@repo/db";
import { WebSocket, WebSocketServer } from "ws";
import { verifyToken } from "./auth/verify-token";
import { sendError } from "./protocol/send-error";
import { getRoomRole } from "./rooms/room-membership";

interface ConnectedUser {
  ws: WebSocket;
  userId: string;
  displayName: string;
  rooms: Map<string, RoomRole>;
  pending: Promise<void>;
  lastCursorAt: number;
}

// Local development shares the API's .env, including its optional PORT.
const hostPort = process.env.NODE_ENV === "production" ? process.env.PORT : undefined;
const port = Number(hostPort) || Number(process.env.WS_PORT) || 8081;
const httpServer = createServer((req, res) => {
  if (req.url === "/health" && (req.method === "GET" || req.method === "HEAD")) {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok" }));
    return;
  }
  res.writeHead(404).end();
});
const server = new WebSocketServer({ server: httpServer, maxPayload: 1_000_000 });
const frontendOrigins = [process.env.FRONTEND_URL || "http://localhost:3000", ...(process.env.ADDITIONAL_FRONTEND_ORIGINS || "").split(",")]
  .map((value) => value.trim())
  .filter(Boolean)
  .map((value) => new URL(value).origin);
const connectedUsers = new Set<ConnectedUser>();

httpServer.listen(port, "0.0.0.0", () => {
  console.log(`WebSocket server listening on port ${port}`);
});

server.on("connection", (ws, request) => {
  ws.on("error", () => console.error("WebSocket connection error"));
  const origin = request.headers.origin;
  if (origin && !frontendOrigins.includes(origin)) {
    ws.close(1008, "Invalid origin");
    return;
  }
  const timeout = setTimeout(() => ws.close(1008, "Authentication required"), 5000);
  ws.once("close", () => clearTimeout(timeout));
  ws.once("message", (data, binary) => {
    clearTimeout(timeout);
    const token = !binary && Buffer.isBuffer(data) && data.length <= 500 ? data.toString() : "";
    const session = token && verifyToken(token);
    if (!session || ws.readyState !== WebSocket.OPEN) {
      ws.close(1008, "Unauthorized");
      return;
    }
    const expiry = setTimeout(() => ws.close(1008, "Session expired"), session.expiresAt - Date.now());
    ws.once("close", () => clearTimeout(expiry));
    registerUser(ws, session.userId);
  });
});

function registerUser(ws: WebSocket, userId: string) {
  const user: ConnectedUser = { ws, userId, displayName: "Member", rooms: new Map(), pending: Promise.resolve(), lastCursorAt: 0 };
  connectedUsers.add(user);

  let queued = 0;
  let bytes = 0;
  ws.on("message", (data, binary) => {
    if (binary || !Buffer.isBuffer(data) || queued >= 256 || bytes + data.length > 4_000_000) {
      ws.close(1008, "Message limit exceeded");
      return;
    }
    queued++;
    bytes += data.length;
    user.pending = user.pending
      .then(() => ws.readyState === WebSocket.OPEN ? handleClientMessage(user, data.toString()) : undefined)
      .catch((error: unknown) => {
        console.error("Failed to process WebSocket message", error);
        sendError(user.ws, "SERVER_ERROR", "The server could not process this message");
      })
      .finally(() => {
        queued--;
        bytes -= data.length;
      });
  });

  ws.on("close", () => {
    connectedUsers.delete(user);
    for (const roomKey of user.rooms.keys()) {
      void broadcastToRoom(roomKey, Number(roomKey), {
        type: "cursor_left", roomId: roomKey, userId: user.userId,
      }).catch((error: unknown) => console.error("Failed to broadcast cursor departure", error));
    }
    user.rooms.clear();
  });
}

async function handleClientMessage(user: ConnectedUser, rawMessage: string) {
  let decoded: unknown;
  try {
    decoded = JSON.parse(rawMessage);
  } catch {
    sendError(user.ws, "INVALID_JSON", "Message must be valid JSON");
    return;
  }

  const parsed = ClientRealtimeMessageSchema.safeParse(decoded);
  if (!parsed.success) {
    sendError(user.ws, "INVALID_MESSAGE", "Message does not match the protocol");
    return;
  }

  try {
    const message = parsed.data;
    const roomKey = String(message.roomId);

    if (message.type === "join_room") {
      const role = await getRoomRole(message.roomId, user.userId);
      if (!role) {
        sendError(user.ws, "ROOM_FORBIDDEN", "You do not have access to this room");
        return;
      }

      user.rooms.set(roomKey, role);
      const profile = await prisma.user.findUnique({
        where: { id: user.userId },
        select: { name: true },
      });
      user.displayName = profile?.name?.trim() || "Member";
      if (user.ws.readyState === WebSocket.OPEN) {
        user.ws.send(JSON.stringify({ type: "room_joined", roomId: roomKey, role, displayName: user.displayName }));
      }
      return;
    }

    if (message.type === "leave_room") {
      user.rooms.delete(roomKey);
      await broadcastToRoom(roomKey, message.roomId, {
        type: "cursor_left", roomId: roomKey, userId: user.userId,
      });
      return;
    }

    if (message.type === "shape_create") {
      await persistAndBroadcastShape(user, roomKey, message.roomId, message.shape);
      return;
    }

    if (message.type === "shape_update") {
      await updateAndBroadcastShape(user, roomKey, message.roomId, message.shape);
      return;
    }

    if (message.type === "shape_delete") {
      await deleteAndBroadcastShape(user, roomKey, message.roomId, message.shapeId, message.version);
      return;
    }

    if (message.type === "cursor") {
      const now = Date.now();
      if (now - user.lastCursorAt < 33) return;
      user.lastCursorAt = now;
      const role = await authorizeRoomWrite(user, roomKey, message.roomId, true);
      if (!role) return;
      await broadcastToRoom(roomKey, message.roomId, {
        type: "cursor_moved", roomId: roomKey, userId: user.userId,
        displayName: user.displayName, x: message.x, y: message.y,
      });
      return;
    }

    await persistAndBroadcast(user, roomKey, message.roomId, message.message);
  } catch (error) {
    console.error("Failed to handle WebSocket message", error);
    sendError(user.ws, "SERVER_ERROR", "The server could not process this message");
  }
}

async function persistAndBroadcastShape(
  sender: ConnectedUser,
  roomKey: string,
  roomId: number,
  shape: BoardShape,
) {
  if (!await authorizeRoomWrite(sender, roomKey, roomId)) return;

  await prisma.roomShape.create({
    data: {
      id: shape.id,
      roomId,
      createdById: sender.userId,
      type: shape.type.toUpperCase() as "RECT" | "ELLIPSE" | "DIAMOND" | "LINE" | "ARROW" | "FREEHAND" | "TEXT",
      version: 1,
      data: { ...shape, version: 1 },
    },
  });

  await broadcastToRoom(roomKey, roomId, {
    type: "shape_created", roomId: roomKey, shape: { ...shape, version: 1 },
  });
}

async function updateAndBroadcastShape(
  sender: ConnectedUser,
  roomKey: string,
  roomId: number,
  shape: BoardShape,
) {
  if (!await authorizeRoomWrite(sender, roomKey, roomId)) return;
  const nextVersion = shape.version + 1;
  const result = await prisma.roomShape.updateMany({
    where: { id: shape.id, roomId, version: shape.version },
    data: {
      type: shape.type.toUpperCase() as "RECT" | "ELLIPSE" | "DIAMOND" | "LINE" | "ARROW" | "FREEHAND" | "TEXT",
      version: nextVersion,
      data: { ...shape, version: nextVersion },
    },
  });
  if (result.count === 0) {
    const current = await prisma.roomShape.findFirst({
      where: { id: shape.id, roomId },
      select: { data: true, version: true },
    });
    if (!current) {
      sender.ws.send(JSON.stringify({
        type: "shape_deleted", roomId: roomKey, shapeId: shape.id,
      }));
      return;
    }
    sender.ws.send(JSON.stringify({
      type: "shape_conflict",
      roomId: roomKey,
      shape: { ...(current.data as object), version: current.version },
    }));
    return;
  }
  await broadcastToRoom(roomKey, roomId, {
    type: "shape_updated", roomId: roomKey, shape: { ...shape, version: nextVersion },
  });
}

async function deleteAndBroadcastShape(
  sender: ConnectedUser,
  roomKey: string,
  roomId: number,
  shapeId: string,
  version: number,
) {
  if (!await authorizeRoomWrite(sender, roomKey, roomId)) return;
  const result = await prisma.roomShape.deleteMany({ where: { id: shapeId, roomId, version } });
  if (result.count === 0) {
    const current = await prisma.roomShape.findFirst({
      where: { id: shapeId, roomId },
      select: { data: true, version: true },
    });
    if (!current) {
      sendError(sender.ws, "SHAPE_NOT_FOUND", "This shape no longer exists");
      return;
    }
    sender.ws.send(JSON.stringify({
      type: "shape_conflict",
      roomId: roomKey,
      shape: { ...(current.data as object), version: current.version },
    }));
    return;
  }
  await broadcastToRoom(roomKey, roomId, { type: "shape_deleted", roomId: roomKey, shapeId });
}

async function authorizeRoomWrite(
  user: ConnectedUser,
  roomKey: string,
  roomId: number,
  allowViewer = false,
) {
  if (!user.rooms.has(roomKey)) {
    sendError(user.ws, "NOT_IN_ROOM", "Join the room before sending updates");
    return null;
  }
  const role = await getRoomRole(roomId, user.userId);
  if (!role) {
    user.rooms.delete(roomKey);
    sendError(user.ws, "ROOM_FORBIDDEN", "You no longer have access to this room");
    return null;
  }
  user.rooms.set(roomKey, role);
  if (!allowViewer && role === "VIEWER") {
    sendError(user.ws, "READ_ONLY", "Your room role does not allow edits");
    return null;
  }
  return role;
}

async function broadcastToRoom(
  roomKey: string,
  roomId: number,
  message: object,
) {
  const event = JSON.stringify(message);
  await Promise.all(Array.from(connectedUsers, async (recipient) => {
    if (!recipient.rooms.has(roomKey)) return;
    const role = await getRoomRole(roomId, recipient.userId);
    if (!role) {
      recipient.rooms.delete(roomKey);
      sendError(recipient.ws, "ROOM_FORBIDDEN", "You no longer have access to this room");
      return;
    }
    recipient.rooms.set(roomKey, role);
    if (recipient.ws.readyState === WebSocket.OPEN) recipient.ws.send(event);
  }));
}

async function persistAndBroadcast(
  sender: ConnectedUser,
  roomKey: string,
  roomId: number,
  message: string,
) {
  if (!sender.rooms.has(roomKey)) {
    sendError(sender.ws, "NOT_IN_ROOM", "Join the room before sending messages");
    return;
  }

  const senderRole = await getRoomRole(roomId, sender.userId);
  if (!senderRole) {
    sender.rooms.delete(roomKey);
    sendError(sender.ws, "ROOM_FORBIDDEN", "You no longer have access to this room");
    return;
  }
  sender.rooms.set(roomKey, senderRole);

  if (senderRole === "VIEWER") {
    sendError(sender.ws, "READ_ONLY", "Your room role does not allow edits");
    return;
  }

  await prisma.chat.create({
    data: { roomId, message, userId: sender.userId },
  });

  const event = JSON.stringify({
    type: "chat",
    roomId: roomKey,
    from: sender.userId,
    message,
  });

  await Promise.all(
    Array.from(connectedUsers, async (recipient) => {
      if (!recipient.rooms.has(roomKey)) return;

      const currentRole = await getRoomRole(roomId, recipient.userId);
      if (!currentRole) {
        recipient.rooms.delete(roomKey);
        sendError(recipient.ws, "ROOM_FORBIDDEN", "You no longer have access to this room");
        return;
      }

      recipient.rooms.set(roomKey, currentRole);
      if (recipient.ws.readyState === WebSocket.OPEN) {
        recipient.ws.send(event);
      }
    }),
  );
}
