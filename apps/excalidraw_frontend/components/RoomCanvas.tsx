"use client";

import { RoomRoleSchema, type RoomRole } from "@repo/common/type";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { WS_URL } from "@/config";
import { getToken } from "@/lib/auth";
import Canvas from "./Canvas";

type RoomEvent = {
  type?: string;
  code?: string;
  roomId?: string | number;
  role?: unknown;
  message?: string;
};

type ConnectionState = "connecting" | "connected" | "reconnecting" | "failed";

const MAX_RETRY_DELAY_MS = 30_000;

function retryDelay(attempt: number) {
  const exponentialDelay = Math.min(1_000 * 2 ** Math.min(attempt, 5), MAX_RETRY_DELAY_MS);
  return Math.round(exponentialDelay * (0.8 + Math.random() * 0.4));
}

export default function RoomCanvas({ roomId }: { roomId: string }) {
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [role, setRole] = useState<RoomRole | null>(null);
  const [authMissing, setAuthMissing] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>("connecting");
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const retryNowRef = useRef<(() => void) | null>(null);

  const retryNow = useCallback(() => retryNowRef.current?.(), []);

  useEffect(() => {
    let disposed = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let currentSocket: WebSocket | undefined;
    let retryCount = 0;
    let retryEnabled = true;
    let retryAtTimer: ReturnType<typeof setInterval> | undefined;

    const parsedRoomId = Number(roomId);
    if (!Number.isSafeInteger(parsedRoomId) || parsedRoomId < 1) {
      setConnectionState("failed");
      setConnectionError("This room link is invalid.");
      return;
    }

    const token = getToken();
    if (!token) {
      setAuthMissing(true);
      setConnectionState("failed");
      return;
    }

    setAuthMissing(false);
    setConnectionError(null);
    setRetryAttempt(0);
    setSocket(null);
    setRole(null);
    setRetryAt(null);

    const clearRetryTimer = () => {
      if (retryTimer) clearTimeout(retryTimer);
      if (retryAtTimer) clearInterval(retryAtTimer);
      retryTimer = undefined;
      retryAtTimer = undefined;
      setRetryAt(null);
    };

    const scheduleReconnect = () => {
      if (disposed || !retryEnabled) return;
      setSocket(null);
      setRole(null);
      const delay = retryDelay(retryCount);
      retryCount += 1;
      setRetryAttempt(retryCount);
      setConnectionState("reconnecting");
      const scheduledAt = Date.now() + delay;
      setRetryAt(scheduledAt);
      retryAtTimer = setInterval(() => {
        if (!disposed && Date.now() >= scheduledAt) setRetryAt(null);
      }, 250);
      retryTimer = setTimeout(connect, delay);
    };

    const connect = () => {
      if (disposed || !retryEnabled) return;
      clearRetryTimer();
      setConnectionState(retryCount === 0 ? "connecting" : "reconnecting");
      setConnectionError(null);

      const ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(token)}`);
      currentSocket = ws;
      let joined = false;

      ws.onopen = () => {
        if (disposed || ws !== currentSocket) return;
        ws.send(JSON.stringify({ type: "join_room", roomId: parsedRoomId }));
      };

      ws.onmessage = (event) => {
        if (disposed || ws !== currentSocket) return;
        let message: RoomEvent;
        try {
          message = JSON.parse(String(event.data));
        } catch {
          setConnectionError("The realtime server sent an invalid response.");
          return;
        }

        if (message.type === "room_joined") {
          if (Number(message.roomId) !== parsedRoomId) return;
          const parsedRole = RoomRoleSchema.safeParse(message.role);
          if (!parsedRole.success) {
            retryEnabled = false;
            setConnectionError("The server returned an unknown room role.");
            setConnectionState("failed");
            ws.close();
            return;
          }
          joined = true;
          retryCount = 0;
          setRetryAttempt(0);
          setRetryAt(null);
          setConnectionError(null);
          setConnectionState("connected");
          setRole(parsedRole.data);
          setSocket(ws);
          return;
        }

        if (message.type === "error" && !joined) {
          const denied = message.code === "ROOM_FORBIDDEN";
          if (denied) retryEnabled = false;
          setConnectionError(message.message ?? "Could not join this room.");
          if (denied) {
            setConnectionState("failed");
            ws.close();
          }
        }
      };

      ws.onerror = () => {
        // Browsers intentionally expose little detail here; onclose schedules retry.
      };

      ws.onclose = (event) => {
        if (disposed || ws !== currentSocket) return;
        setSocket(null);
        setRole(null);
        if (event.code === 1008) {
          retryEnabled = false;
          setConnectionState("failed");
          setConnectionError("Your session is no longer valid. Sign in again to continue.");
          return;
        }
        scheduleReconnect();
      };
    };

    retryNowRef.current = () => {
      if (disposed) return;
      retryEnabled = true;
      clearRetryTimer();
      if (currentSocket && currentSocket.readyState < WebSocket.CLOSING) currentSocket.close();
      setConnectionError(null);
      retryCount = 0;
      connect();
    };

    connect();

    return () => {
      disposed = true;
      retryEnabled = false;
      clearRetryTimer();
      retryNowRef.current = null;
      currentSocket?.close();
    };
  }, [roomId]);

  if (authMissing) {
    return (
      <div className="flex h-screen items-center justify-center text-center">
        <div>
          <p className="mb-4 text-lg">You need to sign in to join this room.</p>
          <Link href="/signin" className="rounded-lg bg-blue-600 px-6 py-2 text-white hover:bg-blue-700">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  if (socket && role && connectionState === "connected") {
    return <Canvas roomId={roomId} socket={socket} role={role} />;
  }

  const failed = connectionState === "failed";
  const message = connectionError ?? (failed ? "Could not connect to this room." : "Reconnecting to the room…");

  return (
    <div className="flex h-screen items-center justify-center px-6 text-center">
      <div className="max-w-md">
        <div className="mx-auto mb-4 flex w-fit items-center gap-2 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-sm text-neutral-700 shadow-sm">
          <span className={`h-2 w-2 rounded-full ${failed ? "bg-red-500" : "animate-pulse bg-amber-500"}`} />
          {failed ? "Connection paused" : connectionState === "connecting" ? "Connecting" : "Reconnecting"}
        </div>
        <p role={connectionError ? "alert" : undefined} className="text-neutral-600">{message}</p>
        {retryAt !== null && !failed && (
          <p className="mt-2 text-sm text-neutral-500">Retry {retryAttempt} is scheduled automatically.</p>
        )}
        {failed && (
          <div className="mt-5 flex justify-center gap-3">
            <button type="button" onClick={retryNow} className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700">
              Try again
            </button>
            {connectionError?.includes("Sign in again") && (
              <Link href="/signin" className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50">
                Sign in
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
