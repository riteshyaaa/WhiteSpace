import { Router, type Router as RouterType } from "express";
import { BoardShapeSchema } from "@repo/common/type";
import { prisma } from "@repo/db";
import { requireAuth } from "../auth/auth.middleware";
import { requireRoomRole } from "./room-access.middleware";

export const shapeRouter: RouterType = Router();

shapeRouter.get(
  "/:roomId/shapes",
  requireAuth,
  requireRoomRole("OWNER", "EDITOR", "VIEWER"),
  async (req, res) => {
    const records = await prisma.roomShape.findMany({
      where: { roomId: Number(req.params.roomId) },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { data: true, version: true },
    });

    const shapes = records.flatMap(({ data, version }) => {
      const parsed = BoardShapeSchema.safeParse({
        ...(typeof data === "object" && data !== null ? data : {}),
        version,
      });
      return parsed.success ? [parsed.data] : [];
    });
    return res.json({ shapes });
  },
);
