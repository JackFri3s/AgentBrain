import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Device } from "../schemas/device.ts";

interface Row {
  id: string;
  name: string;
  created_at: string;
  last_seen_at: string;
}

const COLUMNS = "id, name, created_at, last_seen_at";
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const toDevice = (row: Row): Device => ({
  id: row.id,
  name: row.name,
  createdAt: row.created_at,
  lastSeenAt: row.last_seen_at,
});

/** Paired devices. Only a hash of each login token is kept, so the file cannot leak logins. */
export class DeviceStore {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  add(name: string): { device: Device; token: string } {
    const token = randomBytes(32).toString("base64url");
    const now = new Date().toISOString();
    const device = { id: randomUUID(), name, createdAt: now, lastSeenAt: now };
    this.db
      .prepare(`INSERT INTO devices (${COLUMNS}, token_hash) VALUES (?, ?, ?, ?, ?)`)
      .run(device.id, name, now, now, hash(token));
    return { device, token };
  }

  findByToken(token: string): Device | null {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM devices WHERE token_hash = ?`)
      .get(hash(token)) as Row | undefined;
    return row ? toDevice(row) : null;
  }

  exists(id: string): boolean {
    return this.db.prepare("SELECT 1 FROM devices WHERE id = ?").get(id) !== undefined;
  }

  markSeen(id: string): void {
    this.db
      .prepare("UPDATE devices SET last_seen_at = ? WHERE id = ?")
      .run(new Date().toISOString(), id);
  }

  list(): Device[] {
    const rows = this.db.prepare(`SELECT ${COLUMNS} FROM devices ORDER BY created_at`).all();
    return (rows as unknown as Row[]).map(toDevice);
  }

  remove(id: string): boolean {
    return this.db.prepare("DELETE FROM devices WHERE id = ?").run(id).changes > 0;
  }
}
