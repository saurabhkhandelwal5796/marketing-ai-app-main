import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

const projectDir = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
export default function nextConfig(phase) {
  const config = {
    experimental: {
      optimizePackageImports: ["lucide-react", "recharts"],
    },
  };

  // Prevent Windows OneDrive sync locks (EBUSY) on `.next/dev` during local development.
  if (
    phase === PHASE_DEVELOPMENT_SERVER &&
    process.platform === "win32" &&
    projectDir.toLowerCase().includes("onedrive")
  ) {
    const devRoot = path.join(os.tmpdir(), "marketing-ai-app-dev");
    const devNodeModules = path.join(devRoot, "node_modules");
    const projectNodeModules = path.join(projectDir, "node_modules");
    try {
      fs.mkdirSync(devRoot, { recursive: true });
      if (!fs.existsSync(devNodeModules) && fs.existsSync(projectNodeModules)) {
        fs.symlinkSync(projectNodeModules, devNodeModules, "junction");
      }
      config.distDir = path.relative(projectDir, path.join(devRoot, ".next"));
    } catch {
      // Fallback to default `.next` if symlink/mkdir fails
    }
  }

  return config;
}
