import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { UpdateStatus } from "../schemas/maintenance.ts";

/**
 * How the app talks to deploy/update.sh. The app may not change its own code, so it leaves
 * a request, and a separate system service does the work and reports back.
 */
export class UpdateFiles {
  private readonly requestPath: string;
  private readonly statusPath: string;

  constructor(paths: { request: string; status: string }) {
    this.requestPath = paths.request;
    this.statusPath = paths.status;
  }

  request(sha: string): void {
    writeFileSync(this.requestPath, sha, { mode: 0o600 });
  }

  status(): UpdateStatus {
    if (existsSync(this.requestPath)) return { state: "requested", message: "Starting…" };
    try {
      return UpdateStatus.parse(JSON.parse(readFileSync(this.statusPath, "utf8")));
    } catch {
      return { state: "idle", message: "" };
    }
  }
}
