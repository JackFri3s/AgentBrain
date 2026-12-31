import { cancelRun } from "./api-client.ts";
import { useAction } from "./use-action.ts";

export function StopButton({ runId }: { runId: string }) {
  const { busy, error, run } = useAction();
  return (
    <>
      <button type="button" disabled={busy} onClick={() => run(() => cancelRun(runId))}>
        Stop
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  );
}
