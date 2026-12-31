import { useEffect, useState } from "react";
import type { Memory } from "../../schemas/inbox-proposal.ts";
import { fetchMemory } from "../shared/api-client.ts";

export function MemoryView({ version }: { version: string }) {
  const [memory, setMemory] = useState<Memory | null>(null);

  useEffect(() => {
    let current = true;
    fetchMemory().then(
      (next) => current && setMemory(next),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [version]);

  if (!memory) return null;
  return (
    <details>
      <summary>What Claude remembers</summary>
      <h3>About you</h3>
      <p className="memory">{memory.user || "Nothing yet"}</p>
      <h3>About this project</h3>
      <p className="memory">{memory.project || "Nothing yet"}</p>
    </details>
  );
}
