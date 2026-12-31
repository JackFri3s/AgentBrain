import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { openDatabase } from "../../storage/database.ts";
import { RunStore } from "../../storage/run-store.ts";

it("keeps data when the database is closed and reopened", () => {
  const dir = mkdtempSync(join(tmpdir(), "agentbrain-"));
  const path = join(dir, "nested", "test.db");
  const createdAt = new Date().toISOString();
  const message = { id: "m1", projectId: "p", role: "user" as const, text: "hi", createdAt };
  try {
    const first = openDatabase(path);
    new RunStore(first).addMessage(message);
    first.close();

    const second = openDatabase(path);
    const store = new RunStore(second);
    expect(store.listMessages("p")).toEqual([message]);
    expect(store.listMessages("other")).toEqual([]);
    second.close();
  } finally {
    rmSync(dir, { recursive: true });
  }
});

it("refuses a database from a newer version", () => {
  const dir = mkdtempSync(join(tmpdir(), "agentbrain-"));
  const path = join(dir, "test.db");
  try {
    const db = openDatabase(path);
    db.exec("PRAGMA user_version = 999");
    db.close();
    expect(() => openDatabase(path)).toThrow(/newer version/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
