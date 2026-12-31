import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { ProjectManifest } from "../schemas/project-manifest.ts";

const root = resolve(import.meta.dirname, "..");

/** deploy/update.sh leaves the commit it installed in this file. */
const releaseFile = join(root, "RELEASE");

export const config = {
  // Localhost only. On the server, Tailscale forwards your own devices to it.
  host: "127.0.0.1",
  port: Number(process.env.AGENTBRAIN_PORT ?? 8787),
  dataDir: process.env.AGENTBRAIN_HOME ?? join(homedir(), ".agentbrain"),
  uiDir: join(root, "dist"),
  release: existsSync(releaseFile) ? readFileSync(releaseFile, "utf8").trim() : null,
  updateSource: {
    repo: process.env.AGENTBRAIN_REPO ?? "JackFri3s/AgentBrain",
    branch: process.env.AGENTBRAIN_BRANCH ?? "main",
  },
  updateStatusFile: "/run/agentbrain-updater/status.json",
  // Set by the setup script, where the app is always reached over HTTPS.
  secureCookies: process.env.AGENTBRAIN_HTTPS === "1",
};

/** The first project is AgentBrain itself. More arrive with project files on disk. */
export const defaultProject = ProjectManifest.parse({
  schemaVersion: 1,
  id: "agentbrain",
  name: "AgentBrain",
  repoPath: root,
  defaultBranch: "main",
  checks: [{ id: "check", command: "npm run check" }],
  protectedPaths: [
    ...["runtime/", "server/", "schemas/", "storage/", "deploy/", ".github/"],
    ...["eslint.config.js", "package.json", "package-lock.json"],
  ],
  runCaps: { maxUsd: 3 },
});
