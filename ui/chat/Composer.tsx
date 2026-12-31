import { type FormEvent, type KeyboardEvent, useState } from "react";
import { sendMessage } from "../shared/api-client.ts";

export function Composer({ disabled }: { disabled: boolean }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSend = !disabled && !sending && text.trim() !== "";

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend) return;
    setSending(true);
    setError(null);
    try {
      await sendMessage(text);
      setText("");
    } catch {
      setError("Not sent. Check the connection and try again.");
    } finally {
      setSending(false);
    }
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
