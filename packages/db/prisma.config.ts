import dotenv from "dotenv";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "prisma/config";

const projectRoot = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
dotenv.config({ path: resolve(projectRoot, ".env") });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL,
  },
});
