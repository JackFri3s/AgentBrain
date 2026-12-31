import type { Memory, MemoryEdit } from "../schemas/inbox-proposal.ts";

/** Memory is sent with every new chat, so its size is a running cost. */
export const MEMORY_LIMIT = 8000;

/** Returns the new file, or null when the text to change is missing or not unique. */
export function applyEdit(current: string, { oldText, newText }: MemoryEdit): string | null {
  if (oldText === "") return tidy(`${current.trimEnd()}\n${newText}`);
  const at = current.indexOf(oldText);
  if (at === -1 || current.indexOf(oldText, at + 1) !== -1) return null;
  return tidy(current.slice(0, at) + newText + current.slice(at + oldText.length));
}

function tidy(text: string): string {
  const trimmed = text.replace(/\n{3,}/g, "\n\n").trim();
  return trimmed ? `${trimmed}\n` : "";
}

export function formatMemory(memory: Memory): string {
  const part = (title: string, text: string) => `${title}:\n${text.trim() || "(empty)"}`;
  return `${part("About the owner", memory.user)}\n\n${part("About the project", memory.project)}`;
}
