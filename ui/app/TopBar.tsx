import type { ReactNode } from "react";
import type { Snapshot } from "../../schemas/api.ts";
import { formatUsd } from "../shared/format.ts";

interface Props {
  snapshot: Snapshot;
  connected: boolean;
  children: ReactNode;
}

export function TopBar({ snapshot, connected, children }: Props) {
  const { nodes, project, agentMode } = snapshot;
  const active = nodes.filter((node) => node.status === "running").length;
  // Demo costs are made up, so they never mix with real ones.
  const counted = nodes.filter((node) => node.simulated === (agentMode === "demo"));
  const spent = counted.reduce((sum, node) => sum + node.usage.estimatedUsd, 0);

  return (
    <header className="topbar">
      <strong>{project.name}</strong>
      {children}
      <div className="topbar-facts muted">
        {!connected && <span role="status">Reconnecting…</span>}
        <span>{active} active</span>
        <span>{agentMode === "demo" ? `${formatUsd(spent)} simulated` : formatUsd(spent)}</span>
        {agentMode === "demo" && <span className="demo-tag">Demo agent</span>}
      </div>
    </header>
  );
}
