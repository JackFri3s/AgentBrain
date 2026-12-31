import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { devNull } from "node:os";
import { dirname, join } from "node:path";
import type { MemoryScope } from "../schemas/inbox-proposal.ts";

const FILE = /^(USER\.md|projects\/[a-z0-9-]+\/PROJECT\.md)$/;

/** Memory as Markdown files in their own git repository, so every change can be undone. */
export class MemoryRepo {
  private readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
    if (existsSync(join(dir, ".git"))) return;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.git("init", "--quiet");
    this.git("commit", "--quiet", "--allow-empty", "-m", "Start of memory");
  }

  read(scope: MemoryScope, projectId: string): string {
    const path = join(this.dir, fileFor(scope, projectId));
    return existsSync(path) ? readFileSync(path, "utf8") : "";
  }

  /** Returns the commit that made the change. */
  write(scope: MemoryScope, projectId: string, content: string, reason: string): string {
    this.put(fileFor(scope, projectId), content);
    return this.commit(reason);
  }

  /** False when later changes get in the way. Memory is then left as it was. */
  revert(sha: string): boolean {
    try {
      this.git("revert", "--no-edit", sha);
      return true;
    } catch {
      this.git("reset", "--quiet", "--hard", "HEAD");
      return false;
    }
  }

  exportFiles(): Record<string, string> {
    const paths = this.git("ls-files", "-z").split("\0").filter(Boolean);
    return Object.fromEntries(paths.map((path) => [path, readFileSync(join(this.dir, path), "utf8")]));
  }

  /** Used when restoring a backup. The replaced files stay in the git history. */
  importFiles(files: Record<string, string>): void {
    for (const path of Object.keys(files)) {
      if (!FILE.test(path)) throw new Error(`Unexpected memory file: ${path}`);
    }
    for (const path of Object.keys(this.exportFiles())) this.put(path, files[path] ?? "");
    for (const [path, content] of Object.entries(files)) this.put(path, content);
    this.commit("Restored from a backup");
  }

  private put(path: string, content: string): void {
    const target = join(this.dir, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }

  private commit(message: string): string {
    this.git("add", "--all");
    this.git("commit", "--quiet", "--allow-empty", "-m", message);
    return this.git("rev-parse", "HEAD").trim();
  }

  private git(...args: string[]): string {
    // Ignores personal git settings, which could add signing, hooks or line-ending changes.
    const env = {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      GIT_CONFIG_GLOBAL: devNull,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_AUTHOR_NAME: "AgentBrain",
      GIT_AUTHOR_EMAIL: "agentbrain@localhost",
      GIT_COMMITTER_NAME: "AgentBrain",
      GIT_COMMITTER_EMAIL: "agentbrain@localhost",
    };
    return execFileSync("git", args, { cwd: this.dir, env, encoding: "utf8", stdio: "pipe" });
  }
}

function fileFor(scope: MemoryScope, projectId: string): string {
  return scope === "user" ? "USER.md" : `projects/${projectId}/PROJECT.md`;
}
