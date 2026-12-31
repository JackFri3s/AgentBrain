import type { NodeStatus } from "../../schemas/node-run.ts";

const LABELS: Record<NodeStatus, string> = {
  queued: "Queued",
  running: "Running",
  blocked: "Needs approval",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
};

export function StatusLabel({ status }: { status: NodeStatus }) {
  return (
    <span className="status" data-status={status}>
      {LABELS[status]}
    </span>
  );
}
