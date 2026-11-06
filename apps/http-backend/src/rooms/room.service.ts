import { randomUUID } from "node:crypto";
import { prisma } from "@repo/db";

export async function createRoomForOwner(userId: string, name: string) {
  const baseSlug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "room";
  const slug = `${baseSlug}-${randomUUID().slice(0, 8)}`;
  return prisma.room.create({
    data: {
      name: name.trim(),
      slug,
      adminId: userId,
      memberships: {
        create: {
          userId,
          role: "OWNER",
        },
      },
    },
    select: { id: true, slug: true, name: true },
  });
}

export async function getOrCreatePersonalRoom(userId: string) {
  const slug = `personal-${userId}`;
  const room = await prisma.room.upsert({
    where: { slug },
    create: { name: "Personal board", slug, adminId: userId },
    update: {},
    select: { id: true, adminId: true },
  });

  if (room.adminId !== userId) {
    return null;
  }

  await prisma.roomMember.upsert({
    where: {
      roomId_userId: {
        roomId: room.id,
        userId,
      },
    },
    create: { roomId: room.id, userId, role: "OWNER" },
    update: { role: "OWNER" },
  });

  return room;
}

export async function getRoomForMember(slug: string, userId: string) {
  return prisma.room.findFirst({
    where: {
      slug,
      memberships: { some: { userId } },
    },
    select: { id: true, slug: true, name: true },
  });
}

export async function listRoomsForMember(userId: string) {
  return prisma.roomMember.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      role: true,
      createdAt: true,
      room: {
        select: {
          id: true,
          name: true,
          slug: true,
          createdAt: true,
          _count: { select: { memberships: true } },
        },
      },
    },
  });
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export { isUniqueConstraintError };
