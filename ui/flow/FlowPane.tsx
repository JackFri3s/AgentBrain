import type { NodeRun } from "../../schemas/node-run.ts";
import "./flow.css";
import { NodeCard } from "./NodeCard.tsx";

interface Props {
  nodes: NodeRun[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** One row per run, newest first. Nodes in a run read left to right. */
export function FlowPane({ nodes, selectedId, onSelect }: Props) {
  const runs = [...Map.groupBy(nodes, (node) => node.runId)].reverse();

  return (
    <section className="pane flow" aria-label="Runs">
      <div className="pane-head">
        <h2>Runs</h2>
      </div>
      {runs.length === 0 && <p className="empty">No runs yet. Send a message in chat.</p>}
      <ol className="runs">
        {runs.map(([runId, runNodes]) => (
          <li key={runId} className="run">
            {runNodes.map((node) => (
              <NodeCard
                key={node.id}
                node={node}
                selected={node.id === selectedId}
                onSelect={() => onSelect(node.id)}
              />
            ))}
          </li>
        ))}
      </ol>
    </section>
  );
}
