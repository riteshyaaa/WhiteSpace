const secret = process.env.JWT_SECRET?.trim();
if (!secret || secret.length < 32 || secret === "replace-with-a-long-random-secret") {
  throw new Error("Set JWT_SECRET to a random secret of at least 32 characters in the root .env");
}

export const JWT_SECRET = secret;
