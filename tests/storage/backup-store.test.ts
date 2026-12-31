import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { BackupStore, InvalidBackup } from "../../storage/backup-store.ts";
import { openDatabase } from "../../storage/database.ts";
import { DeviceStore } from "../../storage/device-store.ts";
import { MemoryRepo } from "../../storage/memory-repo.ts";
import { RunStore } from "../../storage/run-store.ts";

function setup() {
  const db = openDatabase(":memory:");
  const store = new RunStore(db);
  const createdAt = new Date().toISOString();
  const say = (text: string) =>
    store.addMessage({ id: text, projectId: "p", role: "user", text, createdAt });
  const texts = () => store.listMessages("p").map((m) => m.text);
  const dir = mkdtempSync(join(tmpdir(), "backups-"));
  const memory = new MemoryRepo(join(dir, "brain"));
  const backups = new BackupStore(db, join(dir, "backups"), memory);
  return { backups, memory, devices: new DeviceStore(db), say, texts };
}

it("restores history on another server without touching its devices", () => {
  const old = setup();
  old.say("before");
  old.memory.write("user", "p", "- Old fact\n", "x");
  old.devices.add("Old phone");
  const file = old.backups.read(old.backups.create().name)!;

  const fresh = setup();
  fresh.say("replaced");
  fresh.memory.write("project", "p", "- New fact\n", "x");
  fresh.devices.add("New phone");
  fresh.backups.restore(file);
  expect(fresh.texts()).toEqual(["before"]);
  expect(fresh.memory.read("user", "p")).toBe("- Old fact\n");
  expect(fresh.memory.read("project", "p")).toBe("");
  expect(fresh.devices.list().map((d) => d.name)).toEqual(["New phone"]);
  // What was replaced can itself be brought back.
  fresh.backups.restore(fresh.backups.read(fresh.backups.list()[0]!.name)!);
  expect(fresh.texts()).toEqual(["replaced"]);
});

it("refuses files that are not backups and keeps the history", () => {
  const { backups, say, texts } = setup();
  say("kept");
  expect(() => backups.restore(Buffer.from("nope"))).toThrow(InvalidBackup);
  expect(() => backups.restore(gzipSync("not a database"))).toThrow(InvalidBackup);
  expect(() => backups.restore(gzipSync(""))).toThrow(InvalidBackup);
  expect(texts()).toEqual(["kept"]);
});

it("keeps the 7 newest and only reads its own files", () => {
  const { backups } = setup();
  for (let day = 1; day <= 9; day++) backups.create(new Date(Date.UTC(2027, 0, day)));
  expect(backups.list()).toHaveLength(7);
  expect(backups.list()[0]!.createdAt).toContain("2027-01-09");
  expect(backups.read("../../etc/passwd")).toBeNull();
});
