import jwt from "jsonwebtoken";
import { JWT_SECRET } from "@repo/backend-common/config";

export function verifyToken(token: string) {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    if (typeof decoded === "string" || typeof decoded.userId !== "string" || typeof decoded.exp !== "number") {
      return null;
    }
    return { userId: decoded.userId, expiresAt: decoded.exp * 1000 };
  } catch {
    return null;
  }
}
