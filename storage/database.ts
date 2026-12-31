import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** Append only: each entry moves the database up one version. */
const MIGRATIONS = [
  `CREATE TABLE messages (
     seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, project_id TEXT NOT NULL, json TEXT NOT NULL);
   CREATE TABLE nodes (
     seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, project_id TEXT NOT NULL,
     status TEXT NOT NULL, json TEXT NOT NULL);
   CREATE TABLE logs (
     seq INTEGER PRIMARY KEY, node_id TEXT NOT NULL, json TEXT NOT NULL);
   CREATE TABLE artifacts (
     seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, node_id TEXT NOT NULL, json TEXT NOT NULL);
   CREATE INDEX logs_by_node ON logs (node_id);
   CREATE INDEX artifacts_by_node ON artifacts (node_id);`,
  `CREATE TABLE chats (
     project_id TEXT PRIMARY KEY, session_id TEXT NOT NULL, counted_usd REAL NOT NULL);
   CREATE TABLE devices (
     id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
     created_at TEXT NOT NULL, last_seen_at TEXT NOT NULL);`,
  `CREATE TABLE proposals (
     seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, project_id TEXT NOT NULL,
     status TEXT NOT NULL, json TEXT NOT NULL);
   ALTER TABLE chats ADD COLUMN memory_sent TEXT NOT NULL DEFAULT '';`,
];

export function openDatabase(path: string): DatabaseSync {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL");
  migrate(db);
  return db;
}

function migrate(db: DatabaseSync): void {
  const row = db.prepare("PRAGMA user_version").get() as { user_version: number };
  if (row.user_version > MIGRATIONS.length) {
    throw new Error("This database was created by a newer version of AgentBrain.");
  }
  MIGRATIONS.slice(row.user_version).forEach((sql, i) => {
    const version = row.user_version + i + 1;
    db.exec(`BEGIN; ${sql} PRAGMA user_version = ${version}; COMMIT;`);
  });
}
