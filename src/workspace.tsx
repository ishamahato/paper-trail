import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays, CircleAlert, Clock3,
  LayoutDashboard, ListOrdered, Package, Pause, Route, ScanSearch, X,
} from 'lucide-react';
import type { Workspace } from './model.ts';
import { Brand, ErrorNotice, PaperArtwork, api, dateLabel } from './ui.tsx';
import { OrdersTable } from './orders-table.tsx';
import type { Filter } from './orders-table.tsx';
import { OrderDrawer } from './order-drawer.tsx';
import { PriorityQueue } from './priority.tsx';

const dateOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' } as const;

function Sidebar({ priorityPage, queueSize }: { priorityPage: boolean; queueSize?: number }) {
  return <aside className="sidebar">
    <Brand />
    <nav className="nav" aria-label="Operations">
      <p className="nav-label">WORKSPACE</p>
      <a href="/" className={!priorityPage ? 'nav-item active' : 'nav-item'} aria-current={!priorityPage ? 'page' : undefined}>
        <LayoutDashboard size={18} /> <span>Order overview</span>
      </a>
      <a href="/priority" className={priorityPage ? 'nav-item active' : 'nav-item'} aria-current={priorityPage ? 'page' : undefined}>
        <ListOrdered size={18} /> <span>Priority queue</span>
        {queueSize !== undefined && <span className="nav-count">{queueSize}</span>}
      </a>
    </nav>
    <div className="sidebar-bottom">
      <a className="nav-item portal-nav" href="/track">
        <ScanSearch size={18} /> <span>Customer tracking</span><ArrowUpRight size={14} />
      </a>
      <div className="sidebar-footer">
        <span className="team-avatar"><Route size={18} /></span>
        <div><strong>Operations</strong><small>PaperTrail workspace</small></div>
      </div>
    </div>
  </aside>;
}

function FocusBanner({ priorityCount }: { priorityCount?: number }) {
  return <section className="focus-banner" aria-labelledby="focus-title">
    <PaperArtwork className="focus-art" />
    <div className="focus-copy">
      <div className="focus-label"><span /> DAILY PRIORITIES</div>
      <h2 id="focus-title">Know what to work on first.</h2>
      <p>{priorityCount === 0 ? 'Your queue is clear. New actionable orders will appear here.'
        : 'Start with the orders that have the tightest deadlines.'}</p>
      <a className="button banner-button" href="/priority">View priority queue <ArrowRight size={16} /></a>
    </div>
  </section>;
}

const METRICS = [
  { key: 'open', title: 'Open orders', detail: 'Across all active stages', icon: Package },
  { key: 'late', title: 'Late orders', detail: 'Past their service deadline', icon: CircleAlert },
  { key: 'risk', title: 'At risk', detail: 'Due within 2 working days', icon: Clock3 },
  { key: 'hold', title: 'On hold', detail: 'Waiting to be resumed', icon: Pause },
] as const;

export function WorkspaceApp({ priorityPage }: { priorityPage: boolean }) {
  const [workspace, setWorkspace] = useState<Workspace>();
  const [requestError, setRequestError] = useState('');
  const [selected, setSelected] = useState<string>();
  const [filter, setFilter] = useState<Filter>('all');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (signal?: AbortSignal) => {
    setRequestError('');
    try {
      setWorkspace(await api<Workspace>('/workspace', { signal }));
    } catch (error) {
      if (!signal?.aborted) setRequestError(error instanceof Error ? error.message : 'Could not load orders.');
    }
  }, []);

  useEffect(() => {
    document.title = priorityPage ? 'Priority queue · PaperTrail' : 'Order overview · PaperTrail';
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [priorityPage, load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const orders = workspace?.orders ?? [];
  const totals = {
    open: orders.filter(order => order.stage !== 'DELIVERED').length,
    late: orders.filter(order => order.deadline === 'LATE').length,
    risk: orders.filter(order => order.deadline === 'AT_RISK').length,
    hold: orders.filter(order => order.stage === 'ON_HOLD').length,
  };

  function showMetric(key: typeof METRICS[number]['key']) {
    setFilter(key);
    document.getElementById('order-list')?.scrollIntoView({ behavior: 'instant', block: 'nearest' });
  }

  return <div className="workspace-shell">
    <a className="skip-link" href="#main">Skip to content</a>
    <Sidebar priorityPage={priorityPage} queueSize={workspace?.priority.length} />
    <div className="workspace-content">
      <header className="topbar">
        <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{priorityPage ? 'Priority queue' : 'Orders'}</strong></div>
        <a className="button button-outline topbar-link" href="/track">Customer portal <ArrowUpRight size={15} /></a>
      </header>
      <main className="dashboard" id="main">
        <div className="page-intro">
          <div>
            <h1>{priorityPage ? 'Priority queue' : 'Order overview'}</h1>
            <p>{priorityPage ? 'The orders to work on first, ranked by their tightest deadline.' : 'Track document orders and stay ahead of service deadlines.'}</p>
          </div>
          {workspace && <span className="date-chip"><CalendarDays size={16} /><time dateTime={workspace.today}>{dateLabel(workspace.today, dateOptions)}</time></span>}
        </div>

        {requestError && <ErrorNotice message={requestError} retry={() => void load()} />}
        {priorityPage ? workspace ? <PriorityQueue workspace={workspace} onOpen={setSelected} />
          : !requestError && <div className="panel loading-panel" role="status">Loading the priority queue…</div>
          : <>
            <FocusBanner priorityCount={workspace?.priority.length} />
            <div className="metrics" aria-label="Order totals">
              {METRICS.map(({ key, title, detail, icon: Icon }) => (
                <button key={key} type="button" disabled={!workspace} onClick={() => showMetric(key)} className="metric" aria-pressed={filter === key}>
                  <span className={`metric-icon metric-${key}`}><Icon size={18} /></span>
                  <span className="metric-title">{title}</span>
                  <span className="metric-value">{workspace ? totals[key] : '–'}</span>
                  <span className="metric-detail">{detail}</span>
                  <ArrowDownRight className="metric-arrow" size={15} />
                </button>
              ))}
            </div>
            {workspace ? <OrdersTable orders={orders} filter={filter} setFilter={setFilter} onOpen={setSelected} />
              : !requestError && <div className="panel loading-panel" role="status">Loading orders…</div>}
          </>}
      </main>
    </div>
    {selected && <OrderDrawer key={selected} reference={selected} onClose={() => setSelected(undefined)}
      onChanged={message => { setNotice(message); void load(); }} />}
    {notice && <div className="toast" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={15} /></button></div>}
  </div>;
}
