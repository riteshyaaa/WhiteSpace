import { BoardShapeSchema, type BoardShape } from "@repo/common/type";
import { BACKEND_URL } from "@/config";

export async function fetchShapes(roomId: string, token: string | null): Promise<BoardShape[]> {
  const response = await fetch(`${BACKEND_URL}/room/${roomId}/shapes`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(`Could not load board shapes (${response.status})`);
  const payload: unknown = await response.json();
  if (typeof payload !== "object" || payload === null || !("shapes" in payload) || !Array.isArray(payload.shapes)) return [];
  return payload.shapes.flatMap((shape) => {
    const parsed = BoardShapeSchema.safeParse(shape);
    return parsed.success ? [parsed.data] : [];
  });
}
