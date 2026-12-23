import rateLimit from "express-rate-limit";
import { Router, type Router as RouterType } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { LoginSchema, UserSchema } from "@repo/common/type";
import { prisma } from "@repo/db";
import { JWT_SECRET } from "@repo/backend-common/config";
import { signupLimiter } from "./signup-limiter";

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
      select: { id: true },
    });

    return res.status(201).json({ userId: user.id, token: issueToken(user.id) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ message: "An account already exists for this email" });
    }
    throw error;
  }
});

const signinLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many sign-in attempts. Try again in 15 minutes." },
});

authRouter.post("/signin", signinLimiter, async (req, res) => {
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

  return res.json({ token: issueToken(user.id) });
});

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function issueToken(userId: string) {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: "1d" });
}
