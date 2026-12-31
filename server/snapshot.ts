import type { Snapshot } from "../schemas/api.ts";
import type { AppDeps } from "./app.ts";

/** Everything a device needs to draw the workspace. */
export function buildSnapshot({ agentMode, project, proposals, store }: AppDeps): Snapshot {
  return {
    agentMode: agentMode(),
    project,
    messages: store.listMessages(project.id),
    nodes: store.listNodes(project.id),
    proposals: [...proposals.listDecided(project.id), ...proposals.listPending(project.id)],
  };
}
