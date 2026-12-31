import type { InboxProposal } from "../../schemas/inbox-proposal.ts";
import "./inbox.css";
import { MemoryView } from "./MemoryView.tsx";
import { ProposalCard } from "./ProposalCard.tsx";

export function InboxPane({ proposals }: { proposals: InboxProposal[] }) {
  const pending = proposals.filter((proposal) => proposal.status === "pending");
  const decided = proposals.filter((proposal) => proposal.status !== "pending").reverse();
  // Reloads what is remembered whenever a decision may have changed it.
  const version = decided.map((proposal) => proposal.id + proposal.status).join();

  return (
    <section className="pane inbox" aria-label="Inbox">
      <div className="pane-head">
        <h2>Inbox</h2>
      </div>
      <div className="inbox-body">
        {pending.length === 0 && (
          <p className="muted">
            Nothing to approve. When Claude wants to remember something, it asks here first.
          </p>
        )}
        {pending.map((proposal) => (
          <ProposalCard key={proposal.id} proposal={proposal} />
        ))}
        <MemoryView version={version} />
        {decided.length > 0 && (
          <details>
            <summary>Earlier decisions</summary>
            {decided.map((proposal) => (
              <ProposalCard key={proposal.id} proposal={proposal} />
            ))}
          </details>
        )}
      </div>
    </section>
  );
}
