CREATE TYPE "RoomRole" AS ENUM ('OWNER', 'EDITOR', 'VIEWER');

CREATE TABLE "RoomMember" (
    "roomId" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "RoomRole" NOT NULL DEFAULT 'VIEWER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoomMember_pkey" PRIMARY KEY ("roomId", "userId")
);

CREATE INDEX "RoomMember_userId_roomId_idx" ON "RoomMember"("userId", "roomId");

ALTER TABLE "RoomMember"
    ADD CONSTRAINT "RoomMember_roomId_fkey"
    FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RoomMember"
    ADD CONSTRAINT "RoomMember_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "RoomMember" ("roomId", "userId", "role", "createdAt")
SELECT "id", "adminId", 'OWNER', "createdAt"
FROM "Room";
