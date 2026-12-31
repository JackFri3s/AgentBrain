import { type FormEvent, useState } from "react";
import { pairDevice } from "../shared/api-client.ts";
import { useAction } from "../shared/use-action.ts";
import "./pairing.css";

function guessDeviceName(): string {
  const agent = navigator.userAgent;
  if (/iPhone/.test(agent)) return "iPhone";
  if (/Android/.test(agent)) return "Android phone";
  if (/iPad/.test(agent)) return "iPad";
  return "Computer";
}

/** The code sits after the # in a pairing link, so it never reaches a server log. */
const codeFromLink = () => /^#pair=(.+)$/.exec(window.location.hash)?.[1] ?? "";

export function PairScreen({ onPaired }: { onPaired: () => void }) {
  const [code, setCode] = useState(codeFromLink);
  const [name, setName] = useState(guessDeviceName);
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!(await run(() => pairDevice(code, name)))) return;
    window.history.replaceState(null, "", "/");
    onPaired();
  }

  return (
    <form className="pair" onSubmit={submit}>
      <h1>Pair this device</h1>
      <p className="muted">
        Enter your setup code, or a code from Settings on a device that is already paired.
      </p>
      <label>
        Code
        <input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          required
        />
      </label>
      <label>
        Device name
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={60}
          required
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy}>
        {busy ? "Pairing…" : "Pair"}
      </button>
    </form>
  );
}
