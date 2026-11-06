import { resolve } from "node:path";
import { loadEnvFile } from "node:process";
import type { NextConfig } from "next";

const workspaceRoot = resolve(process.cwd(), "../..");
loadEnvFile(resolve(workspaceRoot, ".env"));

const nextConfig: NextConfig = {
  turbopack: { root: workspaceRoot },
};

export default nextConfig;
