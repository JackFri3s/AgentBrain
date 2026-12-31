import type { MemoryPort } from "../../runtime/ports.ts";

/** Memory without git, for tests about everything else. */
export class FakeMemory implements MemoryPort {
  private readonly files = { user: "", project: "" };

  read(scope: "user" | "project"): string {
    return this.files[scope];
  }

  write(scope: "user" | "project", _projectId: string, content: string): string {
    this.files[scope] = content;
    return "sha";
  }

  revert(): boolean {
    return false;
  }
}
