import { useCallback, useEffect, useState } from "react";
import { PairScreen } from "../pairing/PairScreen.tsx";
import { fetchSession } from "../shared/api-client.ts";
import { Workspace } from "./Workspace.tsx";

/** Shows the workspace to paired devices and the pairing screen to everyone else. */
export function App() {
  // undefined: not known yet. null: not paired.
  const [deviceId, setDeviceId] = useState<string | null | undefined>(undefined);
  const [offline, setOffline] = useState(false);

  const check = useCallback(
    () =>
      fetchSession().then(
        (session) => {
          setDeviceId(session.deviceId);
          setOffline(false);
        },
        () => setOffline(true),
      ),
    [],
  );

  useEffect(() => void check(), [check]);
  useEffect(() => {
    if (!offline || deviceId !== undefined) return;
    const retry = setInterval(check, 3000);
    return () => clearInterval(retry);
  }, [offline, deviceId, check]);

  if (deviceId === undefined) {
    return <p className="empty">{offline ? "Can’t reach AgentBrain. Retrying…" : "Loading…"}</p>;
  }
  if (deviceId === null) return <PairScreen onPaired={check} />;
  // Losing the stream may mean this device was removed, so check again.
  return <Workspace deviceId={deviceId} onDisconnected={check} />;
}
