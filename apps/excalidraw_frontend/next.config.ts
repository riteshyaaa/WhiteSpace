import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvFile } from "node:process";
import type { NextConfig } from "next";

const workspaceRoot = resolve(process.cwd(), "../..");
const envFile = resolve(workspaceRoot, ".env");
if (existsSync(envFile)) loadEnvFile(envFile);

const nextConfig: NextConfig = {
  turbopack: { root: workspaceRoot },
};

export default nextConfig;
