import { useState } from "react";
import { ChatPane } from "../chat/ChatPane.tsx";
import { FlowPane } from "../flow/FlowPane.tsx";
import { InboxPane } from "../inbox/InboxPane.tsx";
import { Inspector } from "../inspector/Inspector.tsx";
import "./layout.css";
import { TopBar } from "./TopBar.tsx";
import { useWorkspace } from "./use-workspace.ts";
import { type View, ViewTabs } from "./ViewTabs.tsx";

export function App() {
  const { snapshot, activity, connected } = useWorkspace();
  const [view, setView] = useState<View>("chat");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!snapshot) {
    return <p className="empty">{connected ? "Loading…" : "Connecting to AgentBrain…"}</p>;
  }

  const selected = snapshot.nodes.find((node) => node.id === selectedId) ?? null;

  return (
    // On a PC chat is always visible, so the "chat" view shows runs beside it.
    <div className="shell" data-view={view} data-inspecting={selected !== null}>
      <TopBar snapshot={snapshot} connected={connected}>
        <ViewTabs view={view} onChange={setView} placement="top" />
      </TopBar>
      <ChatPane messages={snapshot.messages} nodes={snapshot.nodes} connected={connected} />
      <FlowPane nodes={snapshot.nodes} selectedId={selectedId} onSelect={setSelectedId} />
      <InboxPane />
      {selected && (
        <Inspector
          key={selected.id}
          node={selected}
          activity={activity[selected.id] ?? 0}
          onClose={() => setSelectedId(null)}
        />
      )}
      <ViewTabs
        view={view}
        onChange={(next) => {
          setSelectedId(null);
          setView(next);
        }}
        placement="bottom"
      />
    </div>
  );
}
