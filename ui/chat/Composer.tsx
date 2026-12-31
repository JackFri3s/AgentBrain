import { type FormEvent, type KeyboardEvent, useState } from "react";
import { sendMessage } from "../shared/api-client.ts";
import { useAction } from "../shared/use-action.ts";

export function Composer({ disabled }: { disabled: boolean }) {
  const [text, setText] = useState("");
  const { busy, error, run } = useAction();
  const canSend = !disabled && !busy && text.trim() !== "";

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend) return;
    if (await run(() => sendMessage(text))) setText("");
  }

  function onKeyDown(event: KeyboardEvent) {
    // On a touch keyboard Enter should stay a new line.
    const hasKeyboard = window.matchMedia("(pointer: fine)").matches;
    if (event.key !== "Enter" || event.shiftKey || !hasKeyboard) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    void submit();
  }

  return (
    <form className="composer" onSubmit={submit}>
      {error && <p role="alert">{error}</p>}
      <textarea
        aria-label="Message"
        placeholder="What should AgentBrain do?"
        rows={3}
        maxLength={20000}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <button type="submit" disabled={!canSend}>
        Send
      </button>
    </form>
  );
}
