"use client";

import { useEffect } from "react";
import { BACKEND_URL, WS_URL } from "@/config";

let started = false;

// Kick off both process wake-ups after hydration, never blocking page rendering.
export function WarmServices() {
  useEffect(() => {
    if (started) return;
    started = true;
    const endpoints = [
      BACKEND_URL,
      WS_URL.replace(/^wss:/, "https:").replace(/^ws:/, "http:"),
    ];
    for (const endpoint of endpoints) {
      try {
        const url = new URL("/health", endpoint);
        if (url.protocol !== "https:" && url.protocol !== "http:") continue;
        // Health responses need not be readable; this is only a wake-up hint.
        void fetch(url, { mode: "no-cors", credentials: "omit", cache: "no-store" }).catch(() => {});
      } catch {
        // A missing/malformed endpoint must not prevent the UI from loading.
      }
    }
  }, []);
  return null;
}
