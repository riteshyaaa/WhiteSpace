import { resolve } from "node:path";
import { loadEnvFile } from "node:process";
import type { NextConfig } from "next";

loadEnvFile(resolve(process.cwd(), "../../.env"));

const nextConfig: NextConfig = {
  /* config options here */
};

export default nextConfig;
