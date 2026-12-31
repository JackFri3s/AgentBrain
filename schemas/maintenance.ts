import { z } from "zod";

export const Backup = z.object({
  name: z.string(),
  createdAt: z.iso.datetime(),
  bytes: z.number(),
});
export type Backup = z.infer<typeof Backup>;

export const BackupList = z.object({ backups: z.array(Backup) });

export const CommitSha = z.string().regex(/^[0-9a-f]{40}$/);

/** Written by deploy/update.sh. */
export const UpdateStatus = z.object({
  state: z.enum(["idle", "requested", "installing", "done", "failed"]),
  message: z.string(),
});
export type UpdateStatus = z.infer<typeof UpdateStatus>;

export const VersionInfo = z.object({
  /** null when AgentBrain was started by hand instead of by the setup script. */
  release: CommitSha.nullable(),
  update: UpdateStatus,
});
export type VersionInfo = z.infer<typeof VersionInfo>;

export const AvailableUpdate = z.object({
  sha: CommitSha,
  changes: z.array(z.string()),
  checks: z.enum(["passed", "running", "failed"]),
});
export type AvailableUpdate = z.infer<typeof AvailableUpdate>;

export const UpdateCheck = z.object({ available: AvailableUpdate.nullable() });
export const InstallRequest = z.object({ sha: CommitSha });
