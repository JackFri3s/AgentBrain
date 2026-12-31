import { useState } from "react";
import { ChatPane } from "../chat/ChatPane.tsx";
import { FlowPane } from "../flow/FlowPane.tsx";
import { InboxPane } from "../inbox/InboxPane.tsx";
import { Inspector } from "../inspector/Inspector.tsx";
import { SettingsPane } from "../settings/SettingsPane.tsx";
import "./layout.css";
import { TopBar } from "./TopBar.tsx";
import { useWorkspace } from "./use-workspace.ts";
import { type View, ViewTabs } from "./ViewTabs.tsx";

interface Props {
  deviceId: string;
  onDisconnected: () => void;
}

export function Workspace({ deviceId, onDisconnected }: Props) {
  const { snapshot, activity, connected } = useWorkspace(onDisconnected);
  const [view, setView] = useState<View>("chat");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!snapshot) return <p className="empty">Connecting to AgentBrain…</p>;

  const selected = snapshot.nodes.find((node) => node.id === selectedId) ?? null;
  const waiting = snapshot.proposals.filter((proposal) => proposal.status === "pending").length;
  const changeView = (next: View) => {
    setSelectedId(null);
    setView(next);
  };

  return (
    // On a PC chat is always visible, so the "chat" view shows runs beside it.
    <div className="shell" data-view={view} data-inspecting={selected !== null}>
      <TopBar snapshot={snapshot} connected={connected}>
        <ViewTabs view={view} onChange={changeView} waiting={waiting} placement="top" />
      </TopBar>
      <ChatPane messages={snapshot.messages} nodes={snapshot.nodes} connected={connected} />
      <FlowPane nodes={snapshot.nodes} selectedId={selectedId} onSelect={setSelectedId} />
      <InboxPane proposals={snapshot.proposals} />
      {view === "settings" && <SettingsPane deviceId={deviceId} />}
      {selected && (
        <Inspector
          key={selected.id}
          node={selected}
          activity={activity[selected.id] ?? 0}
          onClose={() => setSelectedId(null)}
        />
      )}
      <ViewTabs view={view} onChange={changeView} waiting={waiting} placement="bottom" />
    </div>
  );
}
