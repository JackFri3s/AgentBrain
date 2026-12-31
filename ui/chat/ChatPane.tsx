import { useEffect, useRef } from "react";
import type { ChatMessage } from "../../schemas/api.ts";
import type { NodeRun } from "../../schemas/node-run.ts";
import { startNewChat } from "../shared/api-client.ts";
import { StopButton } from "../shared/StopButton.tsx";
import { useAction } from "../shared/use-action.ts";
import "./chat.css";
import { Composer } from "./Composer.tsx";

interface Props {
  messages: ChatMessage[];
  nodes: NodeRun[];
  connected: boolean;
}

export function ChatPane({ messages, nodes, connected }: Props) {
  const end = useRef<HTMLDivElement>(null);
  const { busy, error, run } = useAction();
  const active = nodes.find((node) => node.status === "running" || node.status === "queued");
  const working = active !== undefined;

  useEffect(() => {
    // Braces matter: newer browsers return a promise, which React would treat as a cleanup.
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, working]);

  return (
    <section className="pane chat" aria-label="Chat">
      <div className="pane-head">
        <h2>Chat</h2>
        <button
          type="button"
          disabled={busy || working || messages.length === 0 || messages.at(-1)?.role === "note"}
          onClick={() => run(startNewChat)}
        >
          New chat
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="chat-log" aria-live="polite">
        {messages.length === 0 && (
          <p className="empty">
            Ask something about the project. AgentBrain sends workers to read it and reports back.
          </p>
        )}
        {messages.map((message) => (
          <article key={message.id} className="message" data-role={message.role}>
            {message.role !== "note" && (
              <h3>{message.role === "user" ? "You" : "AgentBrain"}</h3>
            )}
            <p>{message.text}</p>
          </article>
        ))}
        {active && (
          <div className="message working">
            <span className="muted">Working…</span>
            <StopButton runId={active.runId} />
          </div>
        )}
        <div ref={end} />
      </div>
      <Composer disabled={!connected} />
    </section>
  );
}
