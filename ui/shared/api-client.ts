import { NodeDetail, StreamEvent } from "../../schemas/api.ts";
import { BackupList, UpdateCheck, VersionInfo } from "../../schemas/maintenance.ts";
import { Memory } from "../../schemas/inbox-proposal.ts";
import { PairingCode, Session, Settings } from "../../schemas/device.ts";

/** The only UI module that talks to the server. */

async function request(method: string, path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined || body instanceof Blob ? {} : { "content-type": "application/json" },
    body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
  }).catch(() => {
    throw new Error("Could not reach AgentBrain. Check your connection.");
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(data.error ?? `Something went wrong (${response.status}).`);
  return data;
}

const id = encodeURIComponent;

export const fetchSession = async () => Session.parse(await request("GET", "/session"));
export const pairDevice = (code: string, name: string) => request("POST", "/pair", { code, name });

export const sendMessage = (text: string) => request("POST", "/messages", { text });
export const startNewChat = () => request("POST", "/chat/new");
export const cancelRun = (runId: string) => request("POST", `/runs/${id(runId)}/cancel`);
export const fetchNodeDetail = async (nodeId: string) =>
  NodeDetail.parse(await request("GET", `/nodes/${id(nodeId)}`));

export type Decision = "approve" | "reject" | "undo";
export const decideProposal = (proposalId: string, decision: Decision) =>
  request("POST", `/inbox/${id(proposalId)}/${decision}`);
export const fetchMemory = async () => Memory.parse(await request("GET", "/inbox/memory"));

export const fetchSettings = async () => Settings.parse(await request("GET", "/settings"));
export const saveApiKey = (key: string) => request("PUT", "/settings/key", { key });
export const removeApiKey = () => request("DELETE", "/settings/key");
export const createPairingCode = async () =>
  PairingCode.parse(await request("POST", "/settings/pairing-codes"));
export const removeDevice = (deviceId: string) =>
  request("DELETE", `/settings/devices/${id(deviceId)}`);

export const fetchBackups = async () =>
  BackupList.parse(await request("GET", "/maintenance/backups")).backups;
export const createBackup = () => request("POST", "/maintenance/backups");
export const backupUrl = (name: string) => `/api/maintenance/backups/${id(name)}`;
export const restoreBackup = (file: File) => request("POST", "/maintenance/restore", file);

export const fetchVersion = async () =>
  VersionInfo.parse(await request("GET", "/maintenance/version"));
export const checkForUpdate = async () =>
  UpdateCheck.parse(await request("GET", "/maintenance/update")).available;
export const installUpdate = (sha: string) => request("POST", "/maintenance/update", { sha });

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
