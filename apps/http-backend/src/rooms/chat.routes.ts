import { Router, type Router as RouterType } from "express";
import { prisma } from "@repo/db";
import { requireRoomRole } from "./room-access.middleware";

export const chatRouter: RouterType = Router();

chatRouter.get(
  "/:roomId",
  requireRoomRole("OWNER", "EDITOR", "VIEWER"),
  async (req, res) => {
    const roomId = Number(req.params.roomId);
    const messages = await prisma.chat.findMany({
      where: { roomId },
      orderBy: { id: "desc" },
      take: 50,
    });
    return res.json({ messages });
  },
);
