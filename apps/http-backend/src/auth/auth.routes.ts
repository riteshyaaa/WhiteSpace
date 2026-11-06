import { Router, type Router as RouterType } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { LoginSchema, UserSchema } from "@repo/common/type";
import { prisma } from "@repo/db";
import { JWT_SECRET } from "@repo/backend-common/config";
import { requireAuth } from "./auth.middleware";
import { issueEmailVerification, hashVerificationToken } from "./email-verification.service";
import { signupLimiter } from "./signup-limiter";
import { verificationLimiter } from "./verification-limiter";

export const authRouter: RouterType = Router();

authRouter.post("/signup", signupLimiter, async (req, res) => {
  const parsed = UserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Invalid input" });
  }

  const existingAccount = await prisma.user.findFirst({
    where: { email: { equals: parsed.data.email, mode: "insensitive" } },
    select: { id: true },
  });
  if (existingAccount) {
    return res.status(409).json({ message: "An account already exists for this email" });
  }

  const hashedPassword = await bcrypt.hash(parsed.data.password, 12);

  try {
    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        password: hashedPassword,
      },
      select: { id: true, email: true },
    });

    let verificationEmailSent = false;
    try {
      await issueEmailVerification(user.id, user.email);
      verificationEmailSent = true;
    } catch (error) {
      console.error("Could not send account verification email", emailErrorCode(error));
    }

    return res.status(201).json({
      userId: user.id,
      emailVerificationRequired: true,
      verificationEmailSent,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ message: "An account already exists for this email" });
    }
    throw error;
  }
});

authRouter.post("/verify-email", async (req, res) => {
  const token = req.body?.token;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return res.status(400).json({ message: "Invalid or expired verification link" });
  }

  const now = new Date();
  const result = await prisma.user.updateMany({
    where: {
      emailVerificationTokenHash: hashVerificationToken(token),
      emailVerificationExpiresAt: { gt: now },
      emailVerifiedAt: null,
    },
    data: {
      emailVerifiedAt: now,
      emailVerificationTokenHash: null,
      emailVerificationExpiresAt: null,
    },
  });
  if (result.count !== 1) {
    return res.status(400).json({ message: "This verification link is invalid, expired, or already used" });
  }
  return res.json({ verified: true });
});

authRouter.post(
  "/email/verification/resend",
  requireAuth,
  verificationLimiter,
  async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { id: true, email: true, emailVerifiedAt: true },
    });
    if (!user) return res.status(404).json({ message: "Account not found" });
    if (user.emailVerifiedAt) return res.json({ sent: false, alreadyVerified: true });

    try {
      await issueEmailVerification(user.id, user.email);
      return res.json({ sent: true });
    } catch (error) {
      console.error("Could not resend account verification email", emailErrorCode(error));
      return res.status(503).json({ message: "Email could not be sent. Check the SMTP settings and try again." });
    }
  },
);

authRouter.post("/signin", async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: "Invalid credentials" });
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: parsed.data.email, mode: "insensitive" } },
  });

  if (!user || !(await bcrypt.compare(parsed.data.password, user.password))) {
    return res.status(401).json({ message: "Invalid credentials" });
  }

  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: "1d" });
  return res.json({ token });
});

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function emailErrorCode(error: unknown) {
  if (typeof error === "object" && error !== null && "code" in error) {
    return String(error.code);
  }
  return error instanceof Error ? error.name : "unknown";
}
