import { readdirSync } from "node:fs";
import { basename, resolve } from "node:path";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const SOURCE = ["schemas", "storage", "runtime", "server", "ui", "tests"];
const BANNED_FOLDERS = ["db", "agents", "lib", "utils", "helpers"];
const BANNED_FILES = /^(utils|helpers|misc|common-utils)\.tsx?$/;

describe("folder names", () => {
  it("uses no banned folder or file names", () => {
    const top = readdirSync(root).filter((name) => BANNED_FOLDERS.includes(name));
    const nested = SOURCE.flatMap((folder) =>
      readdirSync(resolve(root, folder), { recursive: true, encoding: "utf8" }),
    ).filter((path) => BANNED_FILES.test(basename(path)) || BANNED_FOLDERS.includes(basename(path)));
    expect([...top, ...nested]).toEqual([]);
  });
});

describe("import boundaries", () => {
  const eslint = new ESLint({ cwd: root });
  const rulesHit = async (filePath: string, code: string) => {
    const [result] = await eslint.lintText(code, { filePath: resolve(root, filePath) });
    return result!.messages.filter((m) => m.ruleId === "no-restricted-imports").length;
  };

  it.each([
    ["schemas/x.ts", "../storage/run-store.ts"],
    ["storage/x.ts", "../runtime/ports.ts"],
    ["runtime/x.ts", "../storage/run-store.ts"],
    ["runtime/x.ts", "@anthropic-ai/claude-agent-sdk"],
    ["server/x.ts", "../ui/app/App.tsx"],
    ["ui/chat/x.ts", "../../runtime/routing.ts"],
    ["ui/x.ts", "node:fs"],
  ])("%s may not import %s", async (file, target) => {
    expect(await rulesHit(file, `import "${target}";`)).toBe(1);
  });

  it.each([
    ["server/x.ts", "../storage/run-store.ts"],
    ["ui/chat/x.ts", "../../schemas/api.ts"],
    ["ui/chat/x.ts", "../shared/format.ts"],
  ])("%s may import %s", async (file, target) => {
    expect(await rulesHit(file, `import "${target}";`)).toBe(0);
  });
});
