-- CreateEnum
CREATE TYPE "ShapeType" AS ENUM ('RECT', 'ELLIPSE', 'FREEHAND', 'TEXT');

-- CreateTable
CREATE TABLE "RoomShape" (
    "id" TEXT NOT NULL,
    "roomId" INTEGER NOT NULL,
    "createdById" TEXT NOT NULL,
    "type" "ShapeType" NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoomShape_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RoomShape_roomId_createdAt_idx" ON "RoomShape"("roomId", "createdAt");

-- CreateIndex
CREATE INDEX "RoomShape_createdById_idx" ON "RoomShape"("createdById");

-- AddForeignKey
ALTER TABLE "RoomShape" ADD CONSTRAINT "RoomShape_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomShape" ADD CONSTRAINT "RoomShape_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
