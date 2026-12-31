import { randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Backup } from "../schemas/maintenance.ts";
import { openDatabase } from "./database.ts";

const KEEP = 7;
const MAX_BYTES = 1024 ** 3;
const NAME = /^agentbrain-(\d{4}-\d{2}-\d{2})T(\d{2})(\d{2})(\d{2})Z\.db\.gz$/;
const HISTORY_TABLES = ["messages", "nodes", "logs", "artifacts"];

export class InvalidBackup extends Error {}

/** Compressed copies of the history. They hold no API key and no device logins. */
export class BackupStore {
  private readonly db: DatabaseSync;
  private readonly dir: string;

  constructor(db: DatabaseSync, dir: string) {
    this.db = db;
    this.dir = dir;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  }

  create(now = new Date()): Backup {
    const stamp = now.toISOString().slice(0, 19).replaceAll(":", "");
    const name = `agentbrain-${stamp}Z.db.gz`;
    this.withDraft((draft) => {
      this.db.prepare("VACUUM INTO ?").run(draft);
      const copy = new DatabaseSync(draft);
      copy.exec("DELETE FROM devices; DELETE FROM chats; VACUUM;");
      copy.close();
      const packed = `${draft}.gz`;
      writeFileSync(packed, gzipSync(readFileSync(draft)), { mode: 0o600 });
      renameSync(packed, join(this.dir, name));
    });
    for (const old of this.list().slice(KEEP)) rmSync(join(this.dir, old.name));
    return this.list().find((backup) => backup.name === name)!;
  }

  /** Newest first. */
  list(): Backup[] {
    return readdirSync(this.dir)
      .flatMap((name) => {
        const match = NAME.exec(name);
        if (!match) return [];
        const [, day, hours, minutes, seconds] = match;
        const createdAt = `${day}T${hours}:${minutes}:${seconds}Z`;
        return [{ name, createdAt, bytes: statSync(join(this.dir, name)).size }];
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  read(name: string): Buffer | null {
    const known = this.list().some((backup) => backup.name === name);
    return known ? readFileSync(join(this.dir, name)) : null;
  }

  /** Replaces the history. Devices stay paired, and nothing changes if the file is bad. */
  restore(file: Uint8Array): void {
    this.withDraft((draft) => {
      try {
        writeFileSync(draft, gunzipSync(file, { maxOutputLength: MAX_BYTES }), { mode: 0o600 });
        assertAgentBrainDatabase(draft);
        openDatabase(draft).close(); // brings an older backup up to date
      } catch {
        throw new InvalidBackup("This is not a usable AgentBrain backup.");
      }
      this.create();
      this.db.prepare("ATTACH ? AS restored").run(draft);
      try {
        const copy = HISTORY_TABLES.map(
          (table) => `DELETE FROM main.${table};
                      INSERT INTO main.${table} SELECT * FROM restored.${table};`,
        );
        this.db.exec(`BEGIN; ${copy.join("\n")} DELETE FROM main.chats; COMMIT;`);
      } catch (error) {
        if (this.db.isTransaction) this.db.exec("ROLLBACK");
        throw error;
      } finally {
        this.db.exec("DETACH restored");
      }
    });
  }

  private withDraft(work: (path: string) => void): void {
    const draft = join(this.dir, `draft-${randomUUID()}`);
    try {
      work(draft);
    } finally {
      for (const suffix of ["", ".gz", "-wal", "-shm", "-journal"]) {
        rmSync(draft + suffix, { force: true });
      }
    }
  }
}

function assertAgentBrainDatabase(path: string): void {
  const db = new DatabaseSync(path);
  try {
    const check = db.prepare("PRAGMA quick_check").get() as { quick_check: string };
    if (check.quick_check !== "ok") throw new Error("Damaged file");
    for (const table of HISTORY_TABLES) db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get();
  } finally {
    db.close();
  }
}
