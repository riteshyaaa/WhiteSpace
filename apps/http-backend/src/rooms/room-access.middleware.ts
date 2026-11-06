import type { NextFunction, Request, Response } from "express";
import type { RoomRole } from "@repo/common/type";
import { prisma } from "@repo/db";

export function requireRoomRole(...allowedRoles: RoomRole[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const roomId = Number(req.params.roomId);
    if (!Number.isSafeInteger(roomId) || roomId < 1) {
      return res.status(400).json({ message: "Invalid room ID" });
    }

    if (!req.userId) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const membership = await prisma.roomMember.findUnique({
      where: {
        roomId_userId: {
          roomId,
          userId: req.userId,
        },
      },
      select: { role: true },
    });

    if (!membership) {
      return res.status(404).json({ message: "Room not found" });
    }

    if (!allowedRoles.includes(membership.role)) {
      return res.status(403).json({ message: "Insufficient room permissions" });
    }

    return next();
  };
}
