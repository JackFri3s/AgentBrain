import type { DatabaseSync } from "node:sqlite";
import { InboxProposal } from "../schemas/inbox-proposal.ts";

const RECENT = 30;

export class ProposalStore {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  save(proposal: InboxProposal): void {
    this.db
      .prepare(
        `INSERT INTO proposals (id, project_id, status, json) VALUES (?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET status = excluded.status, json = excluded.json`,
      )
      .run(proposal.id, proposal.projectId, proposal.status, JSON.stringify(proposal));
  }

  get(id: string): InboxProposal | null {
    return this.query("id = ?", id)[0] ?? null;
  }

  listPending(projectId: string): InboxProposal[] {
    return this.query("project_id = ? AND status = 'pending' ORDER BY seq", projectId);
  }

  listDecided(projectId: string): InboxProposal[] {
    const where = `project_id = ? AND status <> 'pending' ORDER BY seq DESC LIMIT ${RECENT}`;
    return this.query(where, projectId).reverse();
  }

  private query(where: string, value: string): InboxProposal[] {
    const rows = this.db.prepare(`SELECT json FROM proposals WHERE ${where}`).all(value);
    return (rows as { json: string }[]).map((row) => InboxProposal.parse(JSON.parse(row.json)));
  }
}
