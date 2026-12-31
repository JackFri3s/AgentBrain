export type View = "chat" | "flow" | "inbox";

const TABS = {
  top: [
    { view: "flow", label: "Flow" },
    { view: "inbox", label: "Inbox" },
  ],
  bottom: [
    { view: "chat", label: "Chat" },
    { view: "flow", label: "Runs" },
    { view: "inbox", label: "Inbox" },
  ],
} as const;

interface Props {
  view: View;
  onChange: (view: View) => void;
  placement: "top" | "bottom";
}

export function ViewTabs({ view, onChange, placement }: Props) {
  const current = placement === "top" && view === "chat" ? "flow" : view;
  return (
    <nav className={`tabs tabs-${placement}`} aria-label="Views">
      {TABS[placement].map((tab) => (
        <button
          key={tab.view}
          type="button"
          aria-current={tab.view === current ? "page" : undefined}
          onClick={() => onChange(tab.view)}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
