import { realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

const READ_TOOLS = ["Read", "Glob", "Grep"];

/** Says why a tool call is not allowed, or null if it stays inside the project folder. */
export function refuseRead(
  projectPath: string,
  tool: string,
  input: Record<string, unknown>,
): string | null {
  if (!READ_TOOLS.includes(tool)) return `${tool} is not available to this worker.`;

  const root = realpathSync(projectPath);
  for (const path of [input.file_path, input.path]) {
    if (typeof path === "string" && !isInside(root, path)) {
      return "Only files inside the project folder can be read.";
    }
  }
  const patterns = [tool === "Glob" ? input.pattern : undefined, input.glob];
  for (const pattern of patterns) {
    if (typeof pattern !== "string") continue;
    if (isAbsolute(pattern) || pattern.startsWith("~") || pattern.split(/[\\/{},]/).includes("..")) {
      return "Use a pattern relative to the project folder.";
    }
  }
  return null;
}

function isInside(root: string, path: string): boolean {
  const target = resolve(root, path);
  let real = target;
  try {
    // Follows links, so a link in the project cannot point the agent somewhere else.
    real = realpathSync(target);
  } catch {
    // It does not exist, so there is nothing to follow and nothing to read.
  }
  const fromRoot = relative(root, real);
  return fromRoot !== ".." && !fromRoot.startsWith(`..${sep}`) && !isAbsolute(fromRoot);
}
