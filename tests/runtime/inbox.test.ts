import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { Inbox } from "../../runtime/inbox.ts";
import type { NodeRun } from "../../schemas/node-run.ts";
import { openDatabase } from "../../storage/database.ts";
import { MemoryRepo } from "../../storage/memory-repo.ts";
import { ProposalStore } from "../../storage/proposal-store.ts";

function setup() {
  const proposals = new ProposalStore(openDatabase(":memory:"));
  const memory = new MemoryRepo(mkdtempSync(join(tmpdir(), "brain-")));
  const inbox = new Inbox({ memory, proposals, publish: () => {} });
  const node = { id: "n", projectId: "p" } as NodeRun;
  const propose = (oldText: string, newText: string) => {
    const reply = inbox.propose(node, { scope: "user", oldText, newText, rationale: "Because" });
    return { reply, id: proposals.listPending("p").at(-1)?.id ?? "" };
  };
  return { inbox, proposals, propose, user: () => inbox.readMemory("p").user };
}

it("changes memory only when approved, and can undo it", () => {
  const { inbox, propose, user } = setup();
  const first = propose("", "- Uses $& metric units");
  expect(user()).toBe("");
  expect(inbox.approve(first.id)).toBeNull();
  expect(user()).toBe("- Uses $& metric units\n");
  expect(inbox.approve(first.id)).toMatch(/already decided/);

  const rejected = propose("", "- Something else");
  expect(inbox.reject(rejected.id)).toBeNull();
  expect(inbox.undo(first.id)).toBeNull();
  expect(user()).toBe("");
});

it("notices when memory moved on", () => {
  const { inbox, proposals, propose, user } = setup();
  const added = propose("", "- Lives in Utrecht");
  inbox.approve(added.id);
  const a = propose("Utrecht", "Breda");
  const b = propose("Utrecht", "Delft");
  expect(inbox.approve(a.id)).toBeNull();
  expect(inbox.approve(b.id)).toMatch(/no longer fits/);
  expect(proposals.get(b.id)!.status).toBe("stale");
  expect(inbox.undo(added.id)).toMatch(/changed again later/);
  expect(user()).toBe("- Lives in Breda\n");
});

it("refuses proposals that cannot be applied, repeat or grow without end", () => {
  const { inbox, propose } = setup();
  expect(propose("not there", "x").reply).toMatch(/match exactly one place/);
  propose("", "- Same");
  expect(propose("", "- Same").reply).toMatch(/already waiting/);
  for (let i = 0; i < 5; i++) inbox.approve(propose("", `- ${i}${"x".repeat(1900)}`).id);
  expect(propose("", "x".repeat(1900)).reply).toMatch(/memory is full/);
});
