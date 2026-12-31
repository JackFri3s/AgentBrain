import { useCallback, useEffect, useRef, useState } from "react";
import type { VersionInfo } from "../../schemas/maintenance.ts";
import { fetchVersion } from "../shared/api-client.ts";

const POLL_MS = 3000;

/** Follows an update through the restart, then reloads to get the new screens. */
export function useVersion() {
  const [version, setVersion] = useState<VersionInfo | null>(null);
  const firstRelease = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await fetchVersion();
      firstRelease.current ??= next.release;
      if (next.update.state === "done" && next.release !== firstRelease.current) {
        window.location.reload();
      }
      setVersion(next);
    } catch {
      // Expected while the server restarts; the next poll tries again.
    }
  }, []);

  const state = version?.update.state;
  const installing = state === "requested" || state === "installing";
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const poll = installing ? setInterval(refresh, POLL_MS) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [installing, refresh]);

  return { version, installing, refresh };
}
