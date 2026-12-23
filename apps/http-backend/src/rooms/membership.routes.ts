import { createHash, randomBytes } from "node:crypto";
import { Router, type Router as RouterType } from "express";
import { EditableRoomRoleSchema, RoomInvitationSchema } from "@repo/common/type";
import { prisma } from "@repo/db";
import { requireAuth } from "../auth/auth.middleware";
import { invitationEmailLimiter } from "../email/invitation-limiter";
import { sendRoomInvitationEmail } from "../email/email.service";
import { requireRoomRole } from "./room-access.middleware";
import { listRoomsForMember } from "./room.service";

const tokenPattern = /^[A-Za-z0-9_-]{32,256}$/;

export const membershipsRouter: RouterType = Router();
export const invitationsRouter: RouterType = Router();

membershipsRouter.get("/", requireAuth, async (req, res) => {
  const rooms = await listRoomsForMember(req.userId!);
  return res.json({
    rooms: rooms.map(({ room, role, createdAt }) => ({
      id: room.id,
      name: room.name,
      slug: room.slug,
      createdAt: room.createdAt,
      role,
      joinedAt: createdAt,
      memberCount: room._count.memberships,
    })),
  });
});

membershipsRouter.get(
  "/:roomId",
  requireAuth,
  requireRoomRole("OWNER", "EDITOR", "VIEWER"),
  async (req, res) => {
    const room = await prisma.room.findUnique({
      where: { id: Number(req.params.roomId) },
      select: { id: true, name: true, slug: true, createdAt: true },
    });
    if (!room) return res.status(404).json({ message: "Room not found" });
    return res.json({ room });
  },
);

membershipsRouter.get(
  "/:roomId/members",
  requireAuth,
  requireRoomRole("OWNER", "EDITOR", "VIEWER"),
  async (req, res) => {
    const roomId = Number(req.params.roomId);
    const [members, currentMembership] = await Promise.all([
      prisma.roomMember.findMany({
        where: { roomId },
        orderBy: { createdAt: "asc" },
        select: {
          role: true,
          createdAt: true,
          user: { select: { id: true, name: true, email: true, avatar: true } },
        },
      }),
      prisma.roomMember.findUnique({
        where: { roomId_userId: { roomId, userId: req.userId! } },
        select: { role: true },
      }),
    ]);
    if (!currentMembership) return res.status(403).json({ message: "Room access denied" });
    const visibleMembers = members.map(member => {
      if (currentMembership.role === "OWNER" || member.user.id === req.userId) return member;
      const { id, name, avatar } = member.user;
      return { ...member, user: { id, name, avatar } };
    });
    return res.json({ members: visibleMembers, currentRole: currentMembership.role });
  },
);

membershipsRouter.delete(
  "/:roomId/invitations/:invitationId",
  requireAuth,
  requireRoomRole("OWNER"),
  async (req, res) => {
    const result = await prisma.roomInvitation.deleteMany({
      where: { id: req.params.invitationId, roomId: Number(req.params.roomId), acceptedAt: null },
    });
    if (result.count === 0) return res.status(404).json({ message: "Invitation not found" });
    return res.status(204).end();
  },
);

membershipsRouter.post(
  "/:roomId/invitations",
  requireAuth,
  requireRoomRole("OWNER"),
  invitationEmailLimiter,
  async (req, res) => {
    const parsed = RoomInvitationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Enter a valid email and room role" });
    }

    const roomId = Number(req.params.roomId);
    const invitee = await prisma.user.findFirst({
      where: { email: { equals: parsed.data.email, mode: "insensitive" } },
      select: { id: true },
    });
    if (invitee) {
      const existing = await prisma.roomMember.findUnique({
        where: { roomId_userId: { roomId, userId: invitee.id } },
        select: { role: true },
      });
      if (existing) {
        return res.status(409).json({ message: "This user is already a room member" });
      }
    }

    const token = randomBytes(32).toString("base64url");
    const invitation = await prisma.roomInvitation.create({
      data: {
        roomId,
        createdById: req.userId!,
        email: parsed.data.email,
        role: parsed.data.role,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
      select: { id: true, email: true, role: true, expiresAt: true },
    });

    const [room, inviter] = await Promise.all([
      prisma.room.findUnique({ where: { id: roomId }, select: { name: true } }),
      prisma.user.findUnique({ where: { id: req.userId! }, select: { name: true } }),
    ]);
    let emailSent = false;
    try {
      const invitationUrl = new URL(
        `/invite/${token}`,
        process.env.FRONTEND_URL || "http://localhost:3000",
      ).toString();
      await sendRoomInvitationEmail({
        to: invitation.email,
        roomName: room?.name || "WhiteSpace room",
        inviterName: inviter?.name?.trim() || "A WhiteSpace member",
        role: invitation.role as "EDITOR" | "VIEWER",
        invitationUrl,
      });
      emailSent = true;
    } catch (error) {
      console.error("Could not send room invitation email", emailErrorCode(error));
    }

    return res.status(201).json({
      invitation: { ...invitation, token },
      emailSent,
    });
  },
);

membershipsRouter.get(
  "/:roomId/invitations",
  requireAuth,
  requireRoomRole("OWNER"),
  async (req, res) => {
    const invitations = await prisma.roomInvitation.findMany({
      where: {
        roomId: Number(req.params.roomId),
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
    });
    return res.json({ invitations });
  },
);

membershipsRouter.patch(
  "/:roomId/members/:userId",
  requireAuth,
  requireRoomRole("OWNER"),
  async (req, res) => {
    const parsed = EditableRoomRoleSchema.safeParse(req.body?.role);
    if (!parsed.success) {
      return res.status(400).json({ message: "Role must be EDITOR or VIEWER" });
    }
    const roomId = Number(req.params.roomId);
    const userId = req.params.userId;
    const result = await prisma.roomMember.updateMany({
      where: { roomId, userId, role: { not: "OWNER" } },
      data: { role: parsed.data },
    });
    if (result.count === 0) return res.status(404).json({ message: "Member not found" });
    return res.json({ ok: true });
  },
);

membershipsRouter.delete(
  "/:roomId/members/:userId",
  requireAuth,
  requireRoomRole("OWNER"),
  async (req, res) => {
    const result = await prisma.roomMember.deleteMany({
      where: {
        roomId: Number(req.params.roomId),
        userId: req.params.userId,
        role: { not: "OWNER" },
      },
    });
    if (result.count === 0) return res.status(404).json({ message: "Member not found" });
    return res.status(204).end();
  },
);

invitationsRouter.post("/accept", requireAuth, async (req, res) => {
  const token = req.body?.token;
  if (typeof token !== "string" || !tokenPattern.test(token)) {
    return res.status(400).json({ message: "Invalid invitation" });
  }

  const now = new Date();
  const invitation = await prisma.roomInvitation.findFirst({
    where: { tokenHash: hashToken(token), acceptedAt: null, expiresAt: { gt: now } },
    select: { id: true, roomId: true, role: true, email: true },
  });
  if (!invitation) return res.status(404).json({ message: "Invitation is invalid or expired" });

  const user = await prisma.user.findUnique({
    where: { id: req.userId! },
    select: { email: true },
  });
  if (!user || user.email.toLowerCase() !== invitation.email) {
    return res.status(403).json({ message: "Sign in with the email address this invitation was sent to" });
  }

  const accepted = await prisma.$transaction(async (tx) => {
    const claimed = await tx.roomInvitation.updateMany({
      where: { id: invitation.id, acceptedAt: null, expiresAt: { gt: now } },
      data: { acceptedAt: now },
    });
    if (claimed.count !== 1) return false;
    await tx.roomMember.upsert({
      where: { roomId_userId: { roomId: invitation.roomId, userId: req.userId! } },
      create: { roomId: invitation.roomId, userId: req.userId!, role: invitation.role },
      update: {},
    });
    return true;
  });
  if (!accepted) return res.status(409).json({ message: "Invitation has already been used" });

  const room = await prisma.room.findUnique({
    where: { id: invitation.roomId },
    select: { id: true, slug: true },
  });
  if (!room) return res.status(404).json({ message: "Room no longer exists" });
  return res.json({ room });
});

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function emailErrorCode(error: unknown) {
  if (typeof error === "object" && error !== null && "code" in error) {
    return String(error.code);
  }
  return error instanceof Error ? error.name : "unknown";
}
