import { type FormEvent, useState } from "react";
import { removeApiKey, saveApiKey } from "../shared/api-client.ts";
import { useAction } from "../shared/use-action.ts";

interface Props {
  hasKey: boolean;
  onChanged: () => void;
}

export function ApiKeySection({ hasKey, onChanged }: Props) {
  const [key, setKey] = useState("");
  const { busy, error, run } = useAction();

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!(await run(() => saveApiKey(key)))) return;
    setKey("");
    onChanged();
  }

  async function remove() {
    if (await run(removeApiKey)) onChanged();
  }

  return (
    <section className="settings-group">
      <h2>Claude API key</h2>
      {hasKey ? (
        <>
          <p>A key is saved. New messages use Claude and cost money.</p>
          <button type="button" onClick={remove} disabled={busy}>
            Remove key
          </button>
        </>
      ) : (
        <form onSubmit={save}>
          <p className="muted">
            Without a key you get the demo agent. The key is stored on your server and never shown
            again. Set a monthly spend limit in the Claude Console too.
          </p>
          <label>
            API key
            <input
              type="password"
              value={key}
              onChange={(event) => setKey(event.target.value)}
              autoComplete="off"
              required
            />
          </label>
          <button type="submit" disabled={busy}>
            {busy ? "Checking…" : "Save key"}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
