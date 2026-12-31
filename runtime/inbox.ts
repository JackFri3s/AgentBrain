import { randomUUID } from "node:crypto";
import { type InboxProposal, type Memory, MemoryEdit } from "../schemas/inbox-proposal.ts";
import type { NodeRun } from "../schemas/node-run.ts";
import { applyEdit, MEMORY_LIMIT } from "./memory-edit.ts";
import type { MemoryPort, ProposalStorePort, Publish } from "./ports.ts";

const MAX_PENDING = 20;

export const MemoryProposalInput = MemoryEdit.extend({
  rationale: MemoryEdit.shape.newText.min(1).max(500),
});

export interface InboxDeps {
  memory: MemoryPort;
  proposals: ProposalStorePort;
  publish: Publish;
}

/** The only way memory changes: an agent proposes, the owner decides. */
export class Inbox {
  private readonly deps: InboxDeps;

  constructor(deps: InboxDeps) {
    this.deps = deps;
  }

  readMemory(projectId: string): Memory {
    const { memory } = this.deps;
    return { user: memory.read("user", projectId), project: memory.read("project", projectId) };
  }

  /** Files a proposal and returns a sentence for the agent. Changes no memory. */
  propose(node: NodeRun, input: unknown): string {
    const parsed = MemoryProposalInput.safeParse(input);
    if (!parsed.success) return "Not proposed: the input was not valid.";
    const { rationale, ...edit } = parsed.data;
    const pending = this.deps.proposals.listPending(node.projectId);
    if (pending.length >= MAX_PENDING) return "Not proposed: the inbox is full.";
    if (pending.some(({ edit: other }) => isSameEdit(other, edit))) {
      return "This is already waiting for the owner's approval.";
    }
    const current = this.deps.memory.read(edit.scope, node.projectId);
    const next = applyEdit(current, edit);
    if (next === null) return "Not proposed: oldText must match exactly one place in memory.";
    if (next === current) return "Not proposed: this would change nothing.";
    if (next.length > MEMORY_LIMIT) return "Not proposed: memory is full. Shorten something first.";

    this.save({
      id: randomUUID(),
      projectId: node.projectId,
      sourceNodeId: node.id,
      kind: "memory",
      rationale,
      edit,
      status: "pending",
      appliedSha: null,
      createdAt: new Date().toISOString(),
    });
    return "Proposed. It is not remembered until the owner approves it in the inbox.";
  }

  /** Each decision returns a problem to show the owner, or null when it worked. */
  approve(id: string): string | null {
    const proposal = this.find(id, "pending");
    if (!proposal) return "This was already decided.";
    const { edit, projectId, rationale } = proposal;
    const next = applyEdit(this.deps.memory.read(edit.scope, projectId), edit);
    if (next === null || next.length > MEMORY_LIMIT) {
      this.save({ ...proposal, status: "stale" });
      return "Memory changed since this was proposed, so it no longer fits.";
    }
    const appliedSha = this.deps.memory.write(edit.scope, projectId, next, rationale);
    this.save({ ...proposal, status: "applied", appliedSha });
    return null;
  }

  reject(id: string): string | null {
    const proposal = this.find(id, "pending");
    if (!proposal) return "This was already decided.";
    this.save({ ...proposal, status: "rejected" });
    return null;
  }

  undo(id: string): string | null {
    const proposal = this.find(id, "applied");
    if (!proposal) return "Only an approved change can be undone.";
    if (proposal.appliedSha && !this.deps.memory.revert(proposal.appliedSha)) {
      return "The same text was changed again later, so this can’t be undone by itself.";
    }
    this.save({ ...proposal, status: "undone" });
    return null;
  }

  private find(id: string, status: InboxProposal["status"]): InboxProposal | null {
    const proposal = this.deps.proposals.get(id);
    return proposal?.status === status ? proposal : null;
  }

  private save(proposal: InboxProposal): void {
    this.deps.proposals.save(proposal);
    this.deps.publish({ type: "proposal", proposal });
  }
}

function isSameEdit(a: MemoryEdit, b: MemoryEdit): boolean {
  return a.scope === b.scope && a.oldText === b.oldText && a.newText === b.newText;
}
