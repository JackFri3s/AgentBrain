import type { NodeRun } from "../../schemas/node-run.ts";
import { formatTime, formatUsd } from "../shared/format.ts";
import { StatusLabel } from "../shared/StatusLabel.tsx";

interface Props {
  node: NodeRun;
  selected: boolean;
  onSelect: () => void;
}

export function NodeCard({ node, selected, onSelect }: Props) {
  return (
    <button type="button" className="node-card" aria-pressed={selected} onClick={onSelect}>
      <span className="node-card-row">
        <StatusLabel status={node.status} />
        <span className="muted">{formatTime(node.createdAt)}</span>
      </span>
      <span className="node-card-goal">{node.brief.goal}</span>
      <span className="node-card-row muted">
        <span>
          {node.kind}, {node.tier}
        </span>
        <span>{formatUsd(node.usage.estimatedUsd)}</span>
      </span>
    </button>
  );
}
