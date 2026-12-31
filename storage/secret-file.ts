import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** One secret in one file that only this user account can read. */
export class SecretFile {
  private readonly path: string;

  constructor(path: string) {
    this.path = path;
  }

  read(): string | null {
    try {
      return readFileSync(this.path, "utf8").trim() || null;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  write(secret: string): void {
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 });
    const draft = `${this.path}.new`;
    rmSync(draft, { force: true });
    writeFileSync(draft, secret, { mode: 0o600 });
    renameSync(draft, this.path);
  }

  remove(): void {
    rmSync(this.path, { force: true });
  }
}
