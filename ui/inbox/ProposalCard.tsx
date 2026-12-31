import type { InboxProposal } from "../../schemas/inbox-proposal.ts";
import { type Decision, decideProposal } from "../shared/api-client.ts";
import { useAction } from "../shared/use-action.ts";

const OUTCOME = {
  pending: null,
  applied: "Approved",
  rejected: "Rejected",
  stale: "Out of date",
  undone: "Undone",
};

export function ProposalCard({ proposal }: { proposal: InboxProposal }) {
  const { edit, status } = proposal;
  const { busy, error, run } = useAction();
  const button = (label: string, decision: Decision) => (
    <button
      type="button"
      disabled={busy}
      onClick={() => run(() => decideProposal(proposal.id, decision))}
    >
      {label}
    </button>
  );

  return (
    <article className="proposal">
      <h3>
        {edit.scope === "user" ? "About you" : "About this project"}
        {OUTCOME[status] && `, ${OUTCOME[status].toLowerCase()}`}
      </h3>
      {edit.oldText && (
        <p className="change">
          <span className="muted">Remove</span>
          <del>{edit.oldText}</del>
        </p>
      )}
      {edit.newText && (
        <p className="change">
          <span className="muted">{edit.oldText ? "Replace with" : "Remember"}</span>
          <ins>{edit.newText}</ins>
        </p>
      )}
      <p className="muted">Why: {proposal.rationale}</p>
      {error && <p role="alert">{error}</p>}
      {status === "pending" && (
        <div className="button-row">
          {button("Approve", "approve")}
          {button("Reject", "reject")}
        </div>
      )}
      {status === "applied" && <div className="button-row">{button("Undo", "undo")}</div>}
    </article>
  );
}
