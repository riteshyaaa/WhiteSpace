import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@repo/db";
import { sendVerificationEmail } from "../email/email.service";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export async function issueEmailVerification(userId: string, email: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
  await prisma.user.update({
    where: { id: userId },
    data: {
      emailVerificationTokenHash: hashToken(token),
      emailVerificationExpiresAt: expiresAt,
    },
  });

  const verificationUrl = new URL("/verify-email", process.env.FRONTEND_URL || "http://localhost:3000");
  verificationUrl.searchParams.set("token", token);
  await sendVerificationEmail(email, verificationUrl.toString());
}

export function hashVerificationToken(token: string) {
  return hashToken(token);
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
