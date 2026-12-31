import { type ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import type { Backup } from "../../schemas/maintenance.ts";
import { backupUrl, createBackup, fetchBackups, restoreBackup } from "../shared/api-client.ts";
import { formatSize } from "../shared/format.ts";
import { useAction } from "../shared/use-action.ts";

export function BackupsSection() {
  const [backups, setBackups] = useState<Backup[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [restored, setRestored] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const { busy, error, run } = useAction();

  const reload = useCallback(async () => setBackups(await fetchBackups()), []);
  useEffect(() => void fetchBackups().then(setBackups, () => {}), []);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
    setRestored(false);
    event.target.value = ""; // so the same file can be picked again
  }

  async function restore(chosen: File) {
    const done = await run(async () => {
      await restoreBackup(chosen);
      await reload();
    });
    setRestored(done);
    if (done) setFile(null);
  }

  return (
    <section className="settings-group">
      <h2>Backups</h2>
      <p className="muted">
        Your history is backed up every day and the last 7 copies are kept on the server. Download
        one now and then, in case the server itself is lost.
      </p>
      <ul className="devices">
        {backups.map((backup) => (
          <li key={backup.name}>
            <span>
              {new Date(backup.createdAt).toLocaleString([], {
                dateStyle: "medium",
                timeStyle: "short",
              })}
              <span className="muted">{formatSize(backup.bytes)}</span>
            </span>
            <a href={backupUrl(backup.name)} download={backup.name}>
              Download
            </a>
          </li>
        ))}
      </ul>
      {file ? (
        <>
          <p>Replace the current history with {file.name}? The current history is backed up first.</p>
          <div className="button-row">
            <button type="button" disabled={busy} onClick={() => restore(file)}>
              {busy ? "Restoring…" : "Replace history"}
            </button>
            <button type="button" disabled={busy} onClick={() => setFile(null)}>
              Keep current
            </button>
          </div>
        </>
      ) : (
        <div className="button-row">
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => createBackup().then(reload))}
          >
            Back up now
          </button>
          <button type="button" disabled={busy} onClick={() => picker.current?.click()}>
            Restore from file
          </button>
        </div>
      )}
      <input ref={picker} type="file" hidden aria-label="Backup file" onChange={choose} />
      {restored && <p role="status">History restored.</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
