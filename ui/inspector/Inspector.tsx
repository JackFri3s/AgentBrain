import type { NodeRun } from "../../schemas/node-run.ts";
import { formatTime, formatUsd } from "../shared/format.ts";
import { StatusLabel } from "../shared/StatusLabel.tsx";
import { StopButton } from "../shared/StopButton.tsx";
import "./inspector.css";
import { useNodeDetail } from "./use-node-detail.ts";

interface Props {
  node: NodeRun;
  activity: number;
  onClose: () => void;
}

export function Inspector({ node, activity, onClose }: Props) {
  const { detail, failed } = useNodeDetail(node.id, activity);
  const { usage } = node;

  return (
    <aside className="pane inspector" aria-label="Run details">
      <div className="pane-head">
        <StatusLabel status={node.status} />
        {(node.status === "running" || node.status === "queued") && (
          <StopButton runId={node.runId} />
        )}
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="inspector-body">
        <p className="inspector-goal">{node.brief.goal}</p>
        {node.error && <p className="inspector-error">{node.error.excerpt}</p>}

        <dl className="facts">
          <dt>Task</dt>
          <dd>{node.kind}</dd>
          <dt>Model</dt>
          <dd>
            {node.tier}, {node.effort} effort
          </dd>
          <dt>Tokens</dt>
          <dd>
            {(usage.input + usage.cacheRead + usage.cacheWrite).toLocaleString()} in, {usage.output.toLocaleString()} out
          </dd>
          <dt>Cost</dt>
          <dd>
            {formatUsd(usage.estimatedUsd)}
            {node.simulated ? " simulated" : ` of ${formatUsd(node.caps.maxUsd)} cap`}
          </dd>
        </dl>

        {failed && <p role="alert">Could not load the output and log.</p>}

        {detail?.artifacts.map((artifact) => (
          <section key={artifact.id}>
            <h3>{artifact.name}</h3>
            <pre className="artifact">{artifact.content}</pre>
          </section>
        ))}

        <section>
          <h3>Log</h3>
          <ol className="log">
            {detail?.logs.map((entry, index) => (
              <li key={index}>
                <time className="muted">{formatTime(entry.at)}</time>
                <span>{entry.text}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </aside>
  );
}
