
import ROOMCanvas from "@/components/RoomCanvas"

export default async function CanvasRoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  return <ROOMCanvas roomId={roomId} />;
}
