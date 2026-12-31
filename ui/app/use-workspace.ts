import { useEffect, useReducer, useState } from "react";
import { openEventStream } from "../shared/api-client.ts";
import { applyEvent, emptyWorkspace } from "./workspace-state.ts";

export function useWorkspace() {
  const [state, dispatch] = useReducer(applyEvent, emptyWorkspace);
  const [connected, setConnected] = useState(false);
  useEffect(() => openEventStream(dispatch, setConnected), []);
  return { ...state, connected };
}
