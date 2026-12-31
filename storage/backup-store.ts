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
const HISTORY_TABLES = ["messages", "nodes", "logs", "artifacts", "proposals"];

interface MemoryFiles {
  exportFiles(): Record<string, string>;
  importFiles(files: Record<string, string>): void;
}

export class InvalidBackup extends Error {}

/** Compressed copies of the history and memory. They hold no API key and no device logins. */
export class BackupStore {
  private readonly db: DatabaseSync;
  private readonly dir: string;

  private readonly memory: MemoryFiles;

  constructor(db: DatabaseSync, dir: string, memory: MemoryFiles) {
    this.db = db;
    this.memory = memory;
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
      copy.exec("CREATE TABLE memory_files (path TEXT PRIMARY KEY, content TEXT NOT NULL)");
      const add = copy.prepare("INSERT INTO memory_files (path, content) VALUES (?, ?)");
      for (const [path, content] of Object.entries(this.memory.exportFiles())) add.run(path, content);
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
      let memoryFiles: Record<string, string> | null;
      try {
        writeFileSync(draft, gunzipSync(file, { maxOutputLength: MAX_BYTES }), { mode: 0o600 });
        assertAgentBrainDatabase(draft);
        const backup = openDatabase(draft); // brings an older backup up to date
        memoryFiles = readMemoryFiles(backup);
        backup.close();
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
      if (memoryFiles) this.memory.importFiles(memoryFiles);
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
    db.prepare("SELECT 1 FROM messages, nodes, logs, artifacts LIMIT 1").get();
  } finally {
    db.close();
  }
}

/** Backups from before memory existed have no such table, and leave memory alone. */
function readMemoryFiles(db: DatabaseSync): Record<string, string> | null {
  const table = db.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'memory_files'").get();
  if (!table) return null;
  const rows = db.prepare("SELECT path, content FROM memory_files").all();
  return Object.fromEntries(rows.map((row) => [String(row.path), String(row.content)]));
}
