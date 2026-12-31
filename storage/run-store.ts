import type { DatabaseSync } from "node:sqlite";
import { ChatMessage } from "../schemas/api.ts";
import { Artifact, LogEntry, NodeRun } from "../schemas/node-run.ts";

type Row = { json: string };

/** The only module that knows how runs are laid out in SQLite. */
export class RunStore {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  addMessage(message: ChatMessage): void {
    this.db
      .prepare("INSERT INTO messages (id, project_id, json) VALUES (?, ?, ?)")
      .run(message.id, message.projectId, JSON.stringify(message));
  }

  listMessages(projectId: string): ChatMessage[] {
    const rows = this.db
      .prepare("SELECT json FROM messages WHERE project_id = ? ORDER BY seq")
      .all(projectId) as Row[];
    return rows.map((row) => ChatMessage.parse(JSON.parse(row.json)));
  }

  saveNode(node: NodeRun): void {
    this.db
      .prepare(
        `INSERT INTO nodes (id, project_id, status, json) VALUES (?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET status = excluded.status, json = excluded.json`,
      )
      .run(node.id, node.projectId, node.status, JSON.stringify(node));
  }

  listNodes(projectId: string): NodeRun[] {
    const rows = this.db
      .prepare("SELECT json FROM nodes WHERE project_id = ? ORDER BY seq")
      .all(projectId) as Row[];
    return rows.map((row) => NodeRun.parse(JSON.parse(row.json)));
  }

  listUnfinishedNodes(): NodeRun[] {
    const rows = this.db
      .prepare("SELECT json FROM nodes WHERE status IN ('queued', 'running') ORDER BY seq")
      .all() as Row[];
    return rows.map((row) => NodeRun.parse(JSON.parse(row.json)));
  }

  getChat(projectId: string): { sessionId: string; countedUsd: number } | null {
    const row = this.db
      .prepare("SELECT session_id, counted_usd FROM chats WHERE project_id = ?")
      .get(projectId) as { session_id: string; counted_usd: number } | undefined;
    return row ? { sessionId: row.session_id, countedUsd: row.counted_usd } : null;
  }

  setChat(projectId: string, chat: { sessionId: string; countedUsd: number } | null): void {
    this.db.prepare("DELETE FROM chats WHERE project_id = ?").run(projectId);
    if (!chat) return;
    this.db
      .prepare("INSERT INTO chats (project_id, session_id, counted_usd) VALUES (?, ?, ?)")
      .run(projectId, chat.sessionId, chat.countedUsd);
  }

  addLog(entry: LogEntry): void {
    this.db
      .prepare("INSERT INTO logs (node_id, json) VALUES (?, ?)")
      .run(entry.nodeId, JSON.stringify(entry));
  }

  listLogs(nodeId: string): LogEntry[] {
    const rows = this.db
      .prepare("SELECT json FROM logs WHERE node_id = ? ORDER BY seq")
      .all(nodeId) as Row[];
    return rows.map((row) => LogEntry.parse(JSON.parse(row.json)));
  }

  addArtifact(artifact: Artifact): void {
    this.db
      .prepare("INSERT INTO artifacts (id, node_id, json) VALUES (?, ?, ?)")
      .run(artifact.id, artifact.nodeId, JSON.stringify(artifact));
  }

  listArtifacts(nodeId: string): Artifact[] {
    const rows = this.db
      .prepare("SELECT json FROM artifacts WHERE node_id = ? ORDER BY seq")
      .all(nodeId) as Row[];
    return rows.map((row) => Artifact.parse(JSON.parse(row.json)));
  }
}
