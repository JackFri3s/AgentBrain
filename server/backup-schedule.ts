import type { BackupStore } from "../storage/backup-store.ts";

const DAY_MS = 24 * 60 * 60_000;
const CHECK_MS = 60 * 60_000;

/** Backs up when the newest copy is a day old. Restarts neither skip nor repeat a day. */
export function startDailyBackups(backups: BackupStore): void {
  const backUpIfDue = () => {
    try {
      const newest = backups.list()[0];
      if (!newest || Date.now() - Date.parse(newest.createdAt) >= DAY_MS) backups.create();
    } catch (error) {
      console.error("Backup failed:", error);
    }
  };
  backUpIfDue();
  setInterval(backUpIfDue, CHECK_MS).unref();
}
