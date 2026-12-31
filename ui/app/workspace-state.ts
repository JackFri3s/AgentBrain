import type { Snapshot, StreamEvent } from "../../schemas/api.ts";

export interface WorkspaceState {
  snapshot: Snapshot | null;
  /** Bumped when a node gets new logs or artifacts. */
  activity: Record<string, number>;
}

export const emptyWorkspace: WorkspaceState = { snapshot: null, activity: {} };

export function applyEvent(state: WorkspaceState, event: StreamEvent): WorkspaceState {
  const { snapshot, activity } = state;
  if (event.type === "snapshot") {
    // Anything may have happened while disconnected, so refresh every open detail view.
    const bumped = event.snapshot.nodes.map((n) => [n.id, (activity[n.id] ?? 0) + 1] as const);
    return { snapshot: event.snapshot, activity: Object.fromEntries(bumped) };
  }
  if (!snapshot) return state;
  if (event.type === "mode") {
    return { activity, snapshot: { ...snapshot, agentMode: event.agentMode } };
  }
  if (event.type === "activity") {
    const count = (activity[event.nodeId] ?? 0) + 1;
    return { snapshot, activity: { ...activity, [event.nodeId]: count } };
  }
  if (event.type === "message") {
    const messages = [...snapshot.messages, event.message];
    return { activity, snapshot: { ...snapshot, messages } };
  }
  if (event.type === "proposal") {
    const proposals = addOrReplace(snapshot.proposals, event.proposal);
    return { activity, snapshot: { ...snapshot, proposals } };
  }
  const nodes = addOrReplace(snapshot.nodes, event.node);
  return { activity, snapshot: { ...snapshot, nodes } };
}

function addOrReplace<T extends { id: string }>(items: T[], next: T): T[] {
  const known = items.some((item) => item.id === next.id);
  return known ? items.map((item) => (item.id === next.id ? next : item)) : [...items, next];
}
