/** Proposals arrive with the approval inbox in step 4. */
export function InboxPane() {
  return (
    <section className="pane inbox" aria-label="Inbox">
      <div className="pane-head">
        <h2>Inbox</h2>
      </div>
      <p className="empty">
        Nothing to approve. Proposed changes to memory and code will wait here for your decision.
      </p>
    </section>
  );
}
