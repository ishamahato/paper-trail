import { SERVICES, nextStage } from '../src/model.ts';
import type { Action, ListOrder, Order, PriorityOrder } from '../src/model.ts';

export class OrderError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function addWorkingDays(isoDate: string, days: number): string {
  const date = new Date(isoDate + 'T00:00:00Z');
  while (days > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) days -= 1;
  }
  return date.toISOString().slice(0, 10);
}

export function describeOrder(order: Order, today: string): ListOrder {
  const dueOn = addWorkingDays(order.receivedOn, SERVICES[order.service].days);
  if (order.stage === 'DELIVERED') return { ...order, dueOn, deadline: 'COMPLETE' };
  if (dueOn < today) return { ...order, dueOn, deadline: 'LATE' };
  if (dueOn <= addWorkingDays(today, 2)) return { ...order, dueOn, deadline: 'AT_RISK' };
  return { ...order, dueOn, deadline: 'ON_TRACK' };
}

export interface Change {
  action: Action;
  actor: string;
  reason: string | null;
  version: number;
}

export function parseChange(body: unknown): Change {
  const value = body as Record<string, unknown> | null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new OrderError(400, 'Supply an action, your name, and the current version.');
  }
  if (Object.keys(value).some(key => !['action', 'actor', 'reason', 'version'].includes(key))) {
    throw new OrderError(400, 'The server determines the next stage from the current order and action.');
  }
  const { action, actor, reason, version } = value;
  if (action !== 'advance' && action !== 'hold' && action !== 'resume') {
    throw new OrderError(400, 'Choose advance, hold, or resume.');
  }
  if (typeof actor !== 'string' || !actor.trim() || actor.trim().length > 80) {
    throw new OrderError(400, 'Enter your name (up to 80 characters).');
  }
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) {
    throw new OrderError(400, 'Supply the current order version.');
  }
  if (action === 'hold') {
    if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > 500) {
      throw new OrderError(400, 'Enter a hold reason (up to 500 characters).');
    }
    return { action, actor: actor.trim(), reason: reason.trim(), version };
  }
  return { action, actor: actor.trim(), reason: null, version };
}

export function applyChange(order: Order, change: Change, today: string): Order {
  const updated = { ...order, stageSince: today, version: order.version + 1 };
  if (change.action === 'hold') {
    if (order.stage === 'ON_HOLD' || order.stage === 'DELIVERED') {
      throw new OrderError(409, 'This order cannot be put on hold.');
    }
    if (!change.reason) throw new OrderError(400, 'A hold reason is required.');
    return { ...updated, stage: 'ON_HOLD', heldFrom: order.stage, holdReason: change.reason };
  }
  if (change.action === 'resume') {
    if (order.stage !== 'ON_HOLD' || !order.heldFrom) {
      throw new OrderError(409, 'Only an order on hold can be resumed.');
    }
    return { ...updated, stage: order.heldFrom, heldFrom: null, holdReason: null };
  }

  const stage = nextStage(order.stage);
  if (!stage) throw new OrderError(409, 'This order cannot move to a next stage.');
  return { ...updated, stage };
}

export function rankOrders(orders: ListOrder[], today: string): PriorityOrder[] {
  const cutoff = addWorkingDays(today, 2);
  return orders
    .filter(order => order.stage !== 'ON_HOLD' && order.stage !== 'DELIVERED')
    .map(order => {
      const customerDate = order.neededBy && order.neededBy < order.dueOn ? order.neededBy : null;
      const focusOn = customerDate ?? order.dueOn;
      let reason = 'Next upcoming service deadline';
      if (customerDate) {
        reason = customerDate < today ? 'Customer’s requested date has passed' : 'Customer needs it before the service due date';
      } else if (order.deadline === 'LATE') {
        reason = 'Service deadline has passed';
      } else if (focusOn === today) {
        reason = 'Service deadline is today';
      } else if (focusOn <= cutoff) {
        reason = 'Service deadline is within two working days';
      }
      return { reference: order.reference, focusOn, reason, receivedOn: order.receivedOn };
    })
    .sort((a, b) => a.focusOn.localeCompare(b.focusOn)
      || a.receivedOn.localeCompare(b.receivedOn)
      || a.reference.localeCompare(b.reference))
    .slice(0, 10)
    .map(({ reference, focusOn, reason }) => ({ reference, focusOn, reason }));
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
