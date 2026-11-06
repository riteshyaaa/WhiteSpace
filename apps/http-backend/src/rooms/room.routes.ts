import { Router, type Router as RouterType } from "express";
import { RoomSchema } from "@repo/common/type";
import { requireAuth } from "../auth/auth.middleware";
import {
  createRoomForOwner,
  getOrCreatePersonalRoom,
  getRoomForMember,
  isUniqueConstraintError,
} from "./room.service";

export const roomRouter: RouterType = Router();

roomRouter.post("/default", requireAuth, async (req, res) => {
  const room = await getOrCreatePersonalRoom(req.userId!);
  if (!room) {
    return res.status(403).json({ message: "Room access denied" });
  }
  return res.json({ roomId: room.id });
});

roomRouter.post("/", requireAuth, async (req, res) => {
  const parsed = RoomSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Invalid room name" });
  }

  try {
    const room = await createRoomForOwner(req.userId!, parsed.data.name);
    return res.status(201).json({ roomId: room.id, slug: room.slug, name: room.name });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ message: "A room with this name already exists" });
    }
    throw error;
  }
});

roomRouter.get("/:slug", requireAuth, async (req, res) => {
  const slug = req.params.slug;
  if (!slug) {
    return res.status(400).json({ message: "Room name is required" });
  }

  const room = await getRoomForMember(slug, req.userId!);
  if (!room) {
    return res.status(404).json({ message: "Room not found" });
  }
  return res.json({ roomId: room.id, slug: room.slug, name: room.name });
});
