import express, { type ErrorRequestHandler, type Express } from "express";
import cors from "cors";
import { authRouter } from "./auth/auth.routes";
import { requireAuth } from "./auth/auth.middleware";
import { roomRouter } from "./rooms/room.routes";
import { chatRouter } from "./rooms/chat.routes";
import { invitationsRouter, membershipsRouter } from "./rooms/membership.routes";
import { shapeRouter } from "./rooms/shape.routes";

export const app: Express = express();

const frontendOrigins = [process.env.FRONTEND_URL || "http://localhost:3000", ...(process.env.ADDITIONAL_FRONTEND_ORIGINS || "").split(",")]
  .map((value) => value.trim())
  .filter(Boolean)
  .map((value) => new URL(value).origin);
app.disable("x-powered-by");
// Use the client address forwarded by Render for per-IP rate limits.
if (process.env.RENDER === "true") app.set("trust proxy", 1);
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});
app.use(cors({ origin: frontendOrigins, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(authRouter);
app.use("/room", roomRouter);
app.use("/rooms", membershipsRouter);
app.use("/room", membershipsRouter);
app.use("/room", shapeRouter);
app.use("/invitations", invitationsRouter);
app.use("/chat", requireAuth, chatRouter);

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  console.error("HTTP request failed", error);
  res.status(500).json({ message: "Internal server error" });
};

app.use(errorHandler);
