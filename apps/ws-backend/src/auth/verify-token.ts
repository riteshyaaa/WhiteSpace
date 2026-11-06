import jwt from "jsonwebtoken";
import { JWT_SECRET } from "@repo/backend-common/config";

export function verifyToken(token: string): string | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (typeof decoded === "string" || typeof decoded.userId !== "string") {
      return null;
    }
    return decoded.userId;
  } catch {
    return null;
  }
}
