import { useState } from "react";
import type { AvailableUpdate } from "../../schemas/maintenance.ts";
import { checkForUpdate, installUpdate } from "../shared/api-client.ts";
import { useAction } from "../shared/use-action.ts";
import { useVersion } from "./use-version.ts";

const CHECKS = {
  passed: null,
  running: "Its automatic checks are still running. Check again in a few minutes.",
  failed: "Its automatic checks failed, so it can’t be installed.",
};

export function UpdatesSection() {
  const { version, installing, refresh } = useVersion();
  // undefined: not checked yet. null: already up to date.
  const [found, setFound] = useState<AvailableUpdate | null | undefined>(undefined);
  const { busy, error, run } = useAction();

  if (!version) return null;
  if (!version.release) {
    return (
      <section className="settings-group">
        <h2>Updates</h2>
        <p className="muted">This copy was started by hand, so it is also updated by hand.</p>
      </section>
    );
  }

  return (
    <section className="settings-group">
      <h2>Updates</h2>
      <p className="muted">Installed version: {version.release.slice(0, 7)}</p>
      {installing ? (
        <p role="status">
          Installing. AgentBrain restarts by itself and goes back to this version if the new one
          does not work.
        </p>
      ) : (
        <>
          {version.update.state === "failed" && <p role="alert">{version.update.message}</p>}
          {found === null && <p>You have the latest version.</p>}
          {found && (
            <>
              <p>An update is available:</p>
              <ul className="changes">
                {found.changes.map((change, index) => (
                  <li key={index}>{change}</li>
                ))}
              </ul>
              {CHECKS[found.checks] && <p className="muted">{CHECKS[found.checks]}</p>}
            </>
          )}
          <div className="button-row">
            {found?.checks === "passed" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => installUpdate(found.sha).then(refresh))}
              >
                Install update
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => run(async () => setFound(await checkForUpdate()))}
            >
              Check for updates
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
