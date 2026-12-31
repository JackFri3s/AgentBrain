import { useEffect, useRef } from "react";
import type { ChatMessage } from "../../schemas/api.ts";
import type { NodeRun } from "../../schemas/node-run.ts";
import "./chat.css";
import { Composer } from "./Composer.tsx";

interface Props {
  messages: ChatMessage[];
  nodes: NodeRun[];
  connected: boolean;
}

export function ChatPane({ messages, nodes, connected }: Props) {
  const end = useRef<HTMLDivElement>(null);
  const working = nodes.some((node) => node.status === "queued" || node.status === "running");

  useEffect(() => {
    // Braces matter: newer browsers return a promise, which React would treat as a cleanup.
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, working]);

  return (
    <section className="pane chat" aria-label="Chat">
      <div className="chat-log" aria-live="polite">
        {messages.length === 0 && (
          <p className="empty">
            Send a message to start a run. Include the word “fail” to see what a failed run looks
            like.
          </p>
        )}
        {messages.map((message) => (
          <article key={message.id} className="message" data-role={message.role}>
            <h3>{message.role === "user" ? "You" : "AgentBrain"}</h3>
            <p>{message.text}</p>
          </article>
        ))}
        {working && <p className="message muted">Working…</p>}
        <div ref={end} />
      </div>
      <Composer disabled={!connected} />
    </section>
  );
}
