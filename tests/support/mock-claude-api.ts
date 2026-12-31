import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export type MockBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; name: string; input: Record<string, unknown> };

export interface MockRequest {
  model: string;
  system?: unknown;
  tools?: { name: string }[];
  messages: { role: string; content: unknown }[];
}

export interface MockReply {
  blocks: MockBlock[];
  delayMs?: number;
  usage?: { input: number; output: number };
}

/** A local stand-in for the Claude API, so the real Agent SDK can be tested for free. */
export async function startMockClaudeApi(respond: (request: MockRequest) => MockReply) {
  const requests: MockRequest[] = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    if (req.method !== "POST" || !req.url?.startsWith("/v1/messages")) {
      res.writeHead(200, { "content-type": "application/json" }).end('{"data":[]}');
      return;
    }
    if (req.url.includes("count_tokens")) {
      res.writeHead(200, { "content-type": "application/json" }).end('{"input_tokens":10}');
      return;
    }
    const request = JSON.parse(body) as MockRequest;
    requests.push(request);
    const reply = respond(request);
    if (reply.delayMs) await new Promise((done) => setTimeout(done, reply.delayMs));
    if (!res.destroyed) stream(res, request.model, reply);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requests,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

let counter = 0;

function stream(res: ServerResponse, model: string, reply: MockReply): void {
  const { blocks, usage = { input: 1000, output: 100 } } = reply;
  const send = (type: string, data: object) =>
    res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  const cache = { cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
  res.writeHead(200, { "content-type": "text/event-stream" });
  send("message_start", {
    message: {
      id: `msg_${++counter}`,
      type: "message",
      role: "assistant",
      model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: usage.input, output_tokens: 1, ...cache },
    },
  });
  blocks.forEach((block, index) => {
    const isText = block.type === "text";
    send("content_block_start", {
      index,
      content_block: isText
        ? { type: "text", text: "" }
        : { type: "tool_use", id: `toolu_${++counter}`, name: block.name, input: {} },
    });
    send("content_block_delta", {
      index,
      delta: isText
        ? { type: "text_delta", text: block.text }
        : { type: "input_json_delta", partial_json: JSON.stringify(block.input) },
    });
    send("content_block_stop", { index });
  });
  const stop_reason = blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn";
  send("message_delta", {
    delta: { stop_reason, stop_sequence: null },
    usage: { output_tokens: usage.output },
  });
  send("message_stop", {});
  res.end();
}
