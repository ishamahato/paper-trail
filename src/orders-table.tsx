import { useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Search, SearchX, SlidersHorizontal } from 'lucide-react';
import { SERVICES, STAGES, STAGE_LABELS } from './model.ts';
import type { ListOrder, OrderStage } from './model.ts';
import { CustomerAvatar, DeadlineBadge, StageBadge, dateLabel } from './ui.tsx';

export type Filter = 'all' | 'open' | 'late' | 'risk' | 'hold';
const PER_PAGE = 7;

function passesFilter(order: ListOrder, filter: Filter) {
  switch (filter) {
    case 'open': return order.stage !== 'DELIVERED';
    case 'late': return order.deadline === 'LATE';
    case 'risk': return order.deadline === 'AT_RISK';
    case 'hold': return order.stage === 'ON_HOLD';
    case 'all': return true;
  }
}

const tabs: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All orders' },
  { value: 'late', label: 'Late' },
  { value: 'risk', label: 'At risk' },
  { value: 'hold', label: 'On hold' },
];

interface OrdersTableProps {
  orders: ListOrder[];
  filter: Filter;
  setFilter: (filter: Filter) => void;
  onOpen: (reference: string) => void;
}

export function OrdersTable({ orders, filter, setFilter, onOpen }: OrdersTableProps) {
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState<OrderStage | ''>('');
  const [earliestFirst, setEarliestFirst] = useState(true);
  const [pagination, setPagination] = useState({ filter, page: 1 });
  const term = query.trim().toLowerCase();
  const results = orders.filter(order => passesFilter(order, filter)
    && (!stage || order.stage === stage)
    && [order.reference, order.customerName, order.email, SERVICES[order.service].label].some(value => value.toLowerCase().includes(term))
  ).sort((a, b) => Number(a.stage === 'DELIVERED') - Number(b.stage === 'DELIVERED')
    || (earliestFirst ? 1 : -1) * a.dueOn.localeCompare(b.dueOn)
    || a.reference.localeCompare(b.reference));
  const pageCount = Math.max(1, Math.ceil(results.length / PER_PAGE));
  const page = Math.min(pagination.filter === filter ? pagination.page : 1, pageCount);
  const start = (page - 1) * PER_PAGE;
  const rows = results.slice(start, start + PER_PAGE);

  function goTo(pageNumber: number) {
    setPagination({ filter, page: pageNumber });
  }

  function resetFilters() {
    setFilter('all');
    setStage('');
    setQuery('');
    setPagination({ filter: 'all', page: 1 });
  }

  return <section className="panel order-list" id="order-list" aria-labelledby="orders-heading">
    <div className="list-heading">
      <div>
        <div className="list-title"><h2 id="orders-heading">Orders</h2><span className="count-pill">{orders.length}</span></div>
        <p>Manage orders and see where each one stands.</p>
      </div>
      <div className="list-controls">
        <label className="control search-control">
          <Search size={16} />
          <input type="search" placeholder="Search orders…" aria-label="Search orders" value={query}
            onChange={event => { setQuery(event.target.value); goTo(1); }} />
        </label>
        <label className="control select-control">
          <SlidersHorizontal size={15} />
          <select aria-label="Filter by stage" value={stage} onChange={event => { setStage(event.target.value as OrderStage | ''); goTo(1); }}>
            <option value="">All stages</option>
            {[...STAGES, 'ON_HOLD' as const].map(key => <option key={key} value={key}>{STAGE_LABELS[key]}</option>)}
          </select>
          <ChevronDown className="select-chevron" size={14} />
        </label>
      </div>
    </div>
    <div className="list-tabs" aria-label="Filter by deadline or order status" role="group">
      {[tabs[0], ...(filter === 'open' ? [{ value: 'open' as const, label: 'Open orders' }] : []), ...tabs.slice(1)].map(tab =>
        <button key={tab.value} type="button" aria-pressed={filter === tab.value} className={filter === tab.value ? 'list-tab tab-active' : 'list-tab'}
          onClick={() => { setFilter(tab.value); setPagination({ filter: tab.value, page: 1 }); }}>
          {tab.label}<span>{orders.filter(order => passesFilter(order, tab.value)).length}</span>
        </button>,
      )}
    </div>
    <div className="table-scroll">
      <table className="orders-table">
        <thead><tr>
          <th scope="col">Order</th><th scope="col">Customer</th><th scope="col">Service</th><th scope="col">Stage</th>
          <th scope="col" aria-sort={earliestFirst ? 'ascending' : 'descending'}>
            <button className="sort-button" type="button" onClick={() => { setEarliestFirst(!earliestFirst); goTo(1); }}>
              Due date {earliestFirst ? <ArrowDown size={13} /> : <ArrowUp size={13} />}
            </button>
          </th>
          <th scope="col">Deadline</th><th scope="col"><span className="sr-only">Open order</span></th>
        </tr></thead>
        <tbody>
          {rows.map(order => <tr key={order.reference}>
            <th scope="row"><button type="button" className="order-link" onClick={() => onOpen(order.reference)}>{order.reference}</button></th>
            <td><span className="customer-cell"><CustomerAvatar name={order.customerName} /> <span>{order.customerName}</span></span></td>
            <td>{SERVICES[order.service].label}</td>
            <td><StageBadge stage={order.stage} /></td>
            <td><time className={order.deadline === 'LATE' ? 'late-date' : ''} dateTime={order.dueOn}>{dateLabel(order.dueOn)}</time></td>
            <td><DeadlineBadge deadline={order.deadline} /></td>
            <td><button type="button" className="row-action icon-button" aria-label={`Open order ${order.reference}`} onClick={() => onOpen(order.reference)}><ArrowUpRight size={17} /></button></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    {rows.length > 0 && <ul className="mobile-orders" aria-label="Orders">
      {rows.map(order => <li className="mobile-order" key={order.reference}>
        <div className="mobile-order-top">
          <CustomerAvatar name={order.customerName} />
          <div><strong>{order.customerName}</strong><small>{SERVICES[order.service].label}</small></div>
          <button type="button" className="order-link" onClick={() => onOpen(order.reference)}>{order.reference} <ArrowUpRight size={14} /></button>
        </div>
        <div className="mobile-order-meta">
          <StageBadge stage={order.stage} /><DeadlineBadge deadline={order.deadline} />
          <time className={order.deadline === 'LATE' ? 'late-date' : ''} dateTime={order.dueOn}>Due {dateLabel(order.dueOn, { month: 'short', day: 'numeric' })}</time>
        </div>
      </li>)}
    </ul>}
    {!rows.length && <div className="empty-state">
      <span className="empty-icon"><SearchX size={21} /></span><h3>No matching orders</h3>
      <p>Try a different search or clear your filters.</p>
      <button className="button button-outline" type="button" onClick={resetFilters}>Clear filters</button>
    </div>}
    {results.length > 0 && <footer className="table-footer">
      <span>Showing {start + 1}–{start + rows.length} of {results.length} {results.length === 1 ? 'order' : 'orders'}</span>
      <div className="pagination">
        <button type="button" className="icon-button" aria-label="Previous page" disabled={page === 1} onClick={() => goTo(page - 1)}><ChevronLeft size={16} /></button>
        <span>{page} / {pageCount}</span>
        <button type="button" className="icon-button" aria-label="Next page" disabled={page === pageCount} onClick={() => goTo(page + 1)}><ChevronRight size={16} /></button>
      </div>
    </footer>}
  </section>;
}
