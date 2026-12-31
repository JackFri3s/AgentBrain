import { NodeDetail, StreamEvent } from "../../schemas/api.ts";

/** The only UI module that talks to the server. */

export async function sendMessage(text: string): Promise<void> {
  const response = await fetch("/api/messages", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!response.ok) throw new Error(`Message was not sent (${response.status})`);
}

export async function fetchNodeDetail(nodeId: string): Promise<NodeDetail> {
  const response = await fetch(`/api/nodes/${encodeURIComponent(nodeId)}`);
  if (!response.ok) throw new Error(`Could not load the run (${response.status})`);
  return NodeDetail.parse(await response.json());
}

/** Reconnects by itself; every new connection starts with a full snapshot. */
export function openEventStream(
  onEvent: (event: StreamEvent) => void,
  onConnection: (connected: boolean) => void,
): () => void {
  let source: EventSource;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const connect = () => {
    source = new EventSource("/api/events");
    source.onopen = () => onConnection(true);
    source.onmessage = (message) => onEvent(StreamEvent.parse(JSON.parse(message.data)));
    source.onerror = () => {
      onConnection(false);
      // Browsers give up after some errors, such as a proxy's 502 during a restart.
      if (source.readyState === EventSource.CLOSED) retry = setTimeout(connect, 2000);
    };
  };

  connect();
  return () => {
    clearTimeout(retry);
    source.close();
  };
}
