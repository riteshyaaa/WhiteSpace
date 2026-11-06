import type { RoomRole } from "@repo/common/type";
import { prisma } from "@repo/db";

export async function getRoomRole(
  roomId: number,
  userId: string,
): Promise<RoomRole | null> {
  const membership = await prisma.roomMember.findUnique({
    where: {
      roomId_userId: { roomId, userId },
    },
    select: { role: true },
  });

  return membership?.role ?? null;
}
