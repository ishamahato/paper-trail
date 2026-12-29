import { ArrowRight, CalendarClock, Pause, Sparkles } from 'lucide-react';
import { SERVICES } from './model.ts';
import type { Workspace } from './model.ts';
import { DeadlineBadge, StageBadge, dateLabel } from './ui.tsx';

export function PriorityQueue({ workspace, onOpen }: { workspace: Workspace; onOpen: (reference: string) => void }) {
  const orders = new Map(workspace.orders.map(order => [order.reference, order]));
  const held = workspace.orders.filter(order => order.stage === 'ON_HOLD')
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.reference.localeCompare(b.reference));

  return <>
    <section className="queue-banner">
      <span className="queue-banner-icon"><Sparkles size={23} /></span>
      <div><h2>Today’s worklist</h2><p>Up to 10 active orders, ordered by the earlier of the service due date and the customer’s requested date.</p></div>
      <span className="queue-total">{workspace.priority.length} ready to work</span>
    </section>
    <section className="panel queue-panel" aria-labelledby="queue-title">
      <div className="list-heading"><div><h2 id="queue-title">Ready to work</h2><p>Open an order to review its next step.</p></div></div>
      {workspace.priority.length ? <ol className="queue-list">
        {workspace.priority.map(({ reference, focusOn, reason }) => {
          const order = orders.get(reference)!;
          return <li key={reference} className="queue-row">
            <span className="queue-rank" aria-hidden="true" />
            <div className="queue-order"><button type="button" className="order-link" onClick={() => onOpen(reference)}>{reference}</button><strong>{order.customerName}</strong><span>{SERVICES[order.service].label}</span></div>
            <div className="queue-reason"><span><CalendarClock size={15} /> <time dateTime={focusOn}>{dateLabel(focusOn)}</time></span><small>{reason}</small></div>
            <DeadlineBadge deadline={order.deadline} />
            <button type="button" className="icon-button row-action" aria-label={`Open order ${reference}`} onClick={() => onOpen(reference)}><ArrowRight size={17} /></button>
          </li>;
        })}
      </ol> : <div className="empty-state"><span className="empty-icon"><Sparkles size={21} /></span><h3>You’re caught up</h3><p>There are no actionable orders in the queue.</p></div>}
    </section>
    <section className="panel queue-panel" aria-labelledby="held-title">
      <div className="list-heading">
        <div><div className="list-title"><h2 id="held-title">On hold</h2><span className="count-pill">{held.length}</span></div><p>Review these blockers before resuming work.</p></div>
      </div>
      {held.length ? <ul className="queue-list held-list">
        {held.map(order => <li key={order.reference} className="queue-row">
          <span className="queue-rank hold-symbol"><Pause size={16} /></span>
          <div className="queue-order"><button className="order-link" type="button" onClick={() => onOpen(order.reference)}>{order.reference}</button><strong>{order.customerName}</strong><span>{SERVICES[order.service].label}</span></div>
          <div className="queue-reason"><span>{order.holdReason ?? 'Hold reason was not provided'}</span><small>Service due {dateLabel(order.dueOn)}</small></div>
          <StageBadge stage="ON_HOLD" />
          <button type="button" className="icon-button row-action" aria-label={`Open order ${order.reference}`} onClick={() => onOpen(order.reference)}><ArrowRight size={17} /></button>
        </li>)}
      </ul> : <div className="empty-state"><p>No orders are on hold.</p></div>}
    </section>
  </>;
}
