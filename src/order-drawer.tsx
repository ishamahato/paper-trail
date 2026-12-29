import { useEffect, useRef, useState } from 'react';
import type { FormEvent, MouseEvent } from 'react';
import { ArrowRight, Check, History, Pause, Play, X } from 'lucide-react';
import { SERVICES, STAGES, STAGE_LABELS, nextStage } from './model.ts';
import type { Action, OrderDetail } from './model.ts';
import { DeadlineBadge, ErrorNotice, StageBadge, api, dateLabel, historyTime, post } from './ui.tsx';

interface DrawerProps {
  reference: string;
  onClose: () => void;
  onChanged: (message: string) => void;
}

const actionNames = { advance: 'Move order', hold: 'Place on hold', resume: 'Resume order' };
const historyLabels = { advance: 'Stage advanced', hold: 'Placed on hold', resume: 'Order resumed' };

export function OrderDrawer({ reference, onClose, onChanged }: DrawerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const clickedBackdrop = useRef(false);
  const [detail, setDetail] = useState<OrderDetail>();
  const [readError, setReadError] = useState('');
  const [reload, setReload] = useState(0);
  const [action, setAction] = useState<Action>();
  const [actor, setActor] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setReadError('');
    api<OrderDetail>(`/orders/${encodeURIComponent(reference)}`, { signal: controller.signal })
      .then(setDetail).catch(error => { if (!controller.signal.aborted) setReadError(error.message); });
    return () => controller.abort();
  }, [reference, reload]);

  useEffect(() => { if (action) nameInput.current?.focus(); }, [action]);

  const order = detail?.order;
  const next = order ? nextStage(order.stage) : undefined;
  const workflowStage = order?.stage === 'ON_HOLD' ? order.heldFrom : order?.stage;
  const current = workflowStage ? STAGES.indexOf(workflowStage) : -1;

  function choose(nextAction: Action) {
    setAction(nextAction);
    setReason('');
    setActionError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || !order || busy) return;
    setBusy(true);
    setActionError('');
    try {
      const result = await api<OrderDetail>(`/orders/${encodeURIComponent(reference)}/actions`,
        post({ action, actor, reason, version: order.version }));
      setDetail(result);
      setAction(undefined);
      onChanged(`${reference} · ${STAGE_LABELS[result.order.stage]}`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'The change could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  function closeOnBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (!busy && clickedBackdrop.current && event.target === event.currentTarget) onClose();
  }

  return <dialog ref={dialog} className="order-drawer" aria-labelledby="drawer-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    onPointerDown={event => { clickedBackdrop.current = event.target === event.currentTarget; }}
    onClick={closeOnBackdrop}>
    <div className="drawer-inner">
      <header className="drawer-header">
        <div><span className="drawer-kicker">ORDER DETAILS</span><h2 id="drawer-title">{reference}</h2>{order && <p>{SERVICES[order.service].label} for {order.customerName}</p>}</div>
        <button className="icon-button drawer-close" type="button" aria-label="Close order details" disabled={busy} onClick={onClose}><X size={20} /></button>
      </header>
      <div className="drawer-body">
        {readError && <ErrorNotice message={readError} retry={() => setReload(value => value + 1)} />}
        {!detail && !readError && <p className="muted" role="status">Loading order details…</p>}
        {order && <><div className="drawer-badges"><StageBadge stage={order.stage} /><DeadlineBadge deadline={order.deadline} /></div>
          <dl className="details-grid">
            <div><dt>Received</dt><dd>{dateLabel(order.receivedOn)}</dd></div>
            <div><dt>Service due</dt><dd>{dateLabel(order.dueOn)}</dd></div>
            <div><dt>Customer needs by</dt><dd>{order.neededBy ? dateLabel(order.neededBy) : 'Not provided'}</dd></div>
            <div><dt>In this stage since</dt><dd>{dateLabel(order.stageSince)}</dd></div>
            <div className="detail-wide"><dt>Customer email</dt><dd>{order.email}</dd></div>
          </dl>

          <section className="drawer-section">
            <h3>Order progress</h3>
            <ol className="drawer-stepper">
              {STAGES.map((stage, index) => <li key={stage} aria-current={current === index ? 'step' : undefined} className={index < current ? 'done' : index === current ? 'current' : ''}>
                <span>{index < current ? <Check size={12} /> : index + 1}</span><small>{STAGE_LABELS[stage]}</small>
              </li>)}
            </ol>
            {order.stage === 'ON_HOLD' && <div className="hold-note"><Pause size={17} /><div><strong>Order on hold</strong><p>{order.holdReason ?? 'Hold reason was not provided in the imported record.'}</p></div></div>}
            {order.stage !== 'DELIVERED' && <div className="drawer-actions">
              {next && <button type="button" className="button button-primary" onClick={() => choose('advance')}>Move to {STAGE_LABELS[next].toLowerCase()} <ArrowRight size={15} /></button>}
              {next && <button type="button" className="button button-outline" onClick={() => choose('hold')}><Pause size={15} /> Put on hold</button>}
              {order.stage === 'ON_HOLD' && <button type="button" className="button button-primary" onClick={() => choose('resume')}><Play size={15} /> Resume order</button>}
            </div>}
            {action && <form className="action-form" onSubmit={submit}>
              <h4>{actionNames[action]}</h4>
              {action === 'resume' && order.heldFrom && <p>This order will return to {STAGE_LABELS[order.heldFrom].toLowerCase()}.</p>}
              <label className="field-label">Your name<input ref={nameInput} autoComplete="name" value={actor} onChange={event => setActor(event.target.value)} placeholder="e.g. Alex Morgan" required maxLength={80} /></label>
              {action === 'hold' && <label className="field-label">Reason for hold<textarea value={reason} onChange={event => setReason(event.target.value)} placeholder="What needs to happen before work can resume?" required maxLength={500} rows={3} /></label>}
              {actionError && <ErrorNotice message={actionError} retry={() => { setAction(undefined); setReload(value => value + 1); }} />}
              <div className="drawer-actions"><button className="button button-primary" disabled={busy} type="submit">{busy ? 'Saving…' : 'Confirm change'}</button>
                <button type="button" className="button button-outline" disabled={busy} onClick={() => setAction(undefined)}>Cancel</button></div>
            </form>}
          </section>

          <section className="drawer-section history-section">
            <h3><History size={17} /> Order history</h3>
            {detail.history.length ? <ol className="history-list">{detail.history.map(entry => <li key={entry.id}>
              <span className="history-dot" /><div>
                <strong>{historyLabels[entry.action]}</strong>
                <p>{STAGE_LABELS[entry.fromStage]} <ArrowRight size={12} /> {STAGE_LABELS[entry.toStage]}</p>
                {entry.reason && <p>{entry.reason}</p>}
                <small>{entry.actor} · <time dateTime={entry.occurredAt}>{historyTime(entry.occurredAt)}</time></small>
              </div>
            </li>)}</ol> : <p className="muted">No changes have been recorded since this order was imported.</p>}
          </section>
        </>}
      </div>
    </div>
  </dialog>;
}
