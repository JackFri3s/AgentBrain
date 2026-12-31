import { useEffect, useState } from "react";
import type { NodeDetail } from "../../schemas/api.ts";
import { fetchNodeDetail } from "../shared/api-client.ts";

/** Refetches whenever `activity` changes, ignoring answers that arrive late. */
export function useNodeDetail(nodeId: string, activity: number) {
  const [detail, setDetail] = useState<NodeDetail | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    fetchNodeDetail(nodeId).then(
      (next) => {
        if (!current) return;
        setDetail(next);
        setFailed(false);
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [nodeId, activity]);

  return { detail, failed };
}
