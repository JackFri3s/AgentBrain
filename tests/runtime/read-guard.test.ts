import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { refuseRead } from "../../runtime/read-guard.ts";

const project = mkdtempSync(join(tmpdir(), "guard-"));
symlinkSync("/etc", join(project, "link"));

it.each([
  ["Read", { file_path: join(project, "a.ts") }],
  ["Read", { file_path: "..notes.md" }],
  ["Glob", { pattern: "src/**/*.ts" }],
  ["Grep", { pattern: "\\.\\./", glob: "*.ts" }],
])("allows %s %o", (tool, input) => expect(refuseRead(project, tool, input)).toBeNull());

it.each([
  ["Read", { file_path: "/etc/passwd" }],
  ["Read", { file_path: join(project, "..", "x") }],
  ["Read", { file_path: join(project, "link", "passwd") }],
  ["Glob", { pattern: "/etc/*" }],
  ["Glob", { pattern: "{a,../..}/*" }],
  ["Grep", { pattern: "x", path: "/" }],
  ["Bash", { command: "ls" }],
])("refuses %s %o", (tool, input) => expect(refuseRead(project, tool, input)).not.toBeNull());
