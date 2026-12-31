import type { Snapshot } from "../schemas/api.ts";
import type { AppDeps } from "./app.ts";

/** Everything a device needs to draw the workspace. */
export function buildSnapshot({ agentMode, project, store }: AppDeps): Snapshot {
  return {
    agentMode: agentMode(),
    project,
    messages: store.listMessages(project.id),
    nodes: store.listNodes(project.id),
  };
}
