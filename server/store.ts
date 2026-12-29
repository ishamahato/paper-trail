import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { CustomerStatus, HistoryEntry, Order } from '../src/model.ts';
import { applyChange, describeOrder, normalizeEmail, OrderError, rankOrders } from './rules.ts';
import type { Change } from './rules.ts';

type SampleOrder = Omit<Order, 'version'>;
const sample = JSON.parse(readFileSync(new URL('../orders.json', import.meta.url), 'utf8')) as SampleOrder[];

export function openStore(path: string, today: string, seed = sample) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path, { timeout: 5000 });
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS orders (
      reference TEXT PRIMARY KEY,
      customerName TEXT NOT NULL,
      email TEXT NOT NULL,
      service TEXT NOT NULL CHECK (service IN ('POLICE_CERT','APOSTILLE','FINGERPRINT')),
      receivedOn TEXT NOT NULL,
      stage TEXT NOT NULL CHECK (stage IN ('RECEIVED','DOCS_CHECKED','SUBMITTED','ISSUED','DELIVERED','ON_HOLD')),
      stageSince TEXT NOT NULL,
      neededBy TEXT,
      heldFrom TEXT CHECK (heldFrom IN ('RECEIVED','DOCS_CHECKED','SUBMITTED','ISSUED')),
      holdReason TEXT,
      version INTEGER NOT NULL DEFAULT 0,
      CHECK ((stage = 'ON_HOLD' AND heldFrom IS NOT NULL)
        OR (stage <> 'ON_HOLD' AND heldFrom IS NULL AND holdReason IS NULL))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS order_history (
      id INTEGER PRIMARY KEY,
      reference TEXT NOT NULL REFERENCES orders(reference),
      action TEXT NOT NULL CHECK (action IN ('advance','hold','resume')),
      fromStage TEXT NOT NULL,
      toStage TEXT NOT NULL,
      actor TEXT NOT NULL,
      occurredAt TEXT NOT NULL,
      reason TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS history_by_order ON order_history(reference, id DESC);
  `);

  function transaction<T>(operation: () => T): T {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  const insert = db.prepare(`
    INSERT INTO orders (reference, customerName, email, service, receivedOn, stage, stageSince, neededBy, heldFrom, holdReason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(reference) DO NOTHING
  `);
  transaction(() => {
    for (const order of seed) {
      insert.run(order.reference, order.customerName, normalizeEmail(order.email), order.service,
        order.receivedOn, order.stage, order.stageSince, order.neededBy, order.heldFrom, order.holdReason);
    }
  });

  const selectAll = db.prepare('SELECT * FROM orders ORDER BY reference');
  const selectOrder = db.prepare('SELECT * FROM orders WHERE reference = ?');
  const selectHistory = db.prepare(`
    SELECT id, action, fromStage, toStage, actor, occurredAt, reason
    FROM order_history WHERE reference = ? ORDER BY id DESC
  `);
  const selectCustomer = db.prepare(`
    SELECT reference, service, stage, stageSince, heldFrom, receivedOn
    FROM orders WHERE reference = ? AND email = ?
  `);
  const updateOrder = db.prepare(`
    UPDATE orders SET stage = ?, stageSince = ?, heldFrom = ?, holdReason = ?, version = ? WHERE reference = ?
  `);
  const insertHistory = db.prepare(`
    INSERT INTO order_history (reference, action, fromStage, toStage, actor, occurredAt, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  function getOrder(reference: string): Order {
    const order = selectOrder.get(reference) as Order | undefined;
    if (!order) throw new OrderError(404, 'Order not found.');
    return order;
  }

  function detail(reference: string) {
    return {
      order: describeOrder(getOrder(reference), today),
      history: selectHistory.all(reference) as unknown as HistoryEntry[],
    };
  }

  return {
    workspace() {
      const orders = (selectAll.all() as unknown as Order[]).map(order => describeOrder(order, today));
      return { today, orders, priority: rankOrders(orders, today) };
    },
    detail,
    change(reference: string, change: Change) {
      return transaction(() => {
        const order = getOrder(reference);
        if (change.version !== order.version) {
          throw new OrderError(409, 'This order changed while you were viewing it. Refresh before making another change.');
        }
        const updated = applyChange(order, change, today);
        updateOrder.run(updated.stage, updated.stageSince, updated.heldFrom, updated.holdReason, updated.version, reference);
        insertHistory.run(reference, change.action, order.stage, updated.stage, change.actor,
          new Date().toISOString(), change.reason);
        return detail(reference);
      });
    },
    lookup(reference: string, email: string): CustomerStatus {
      const order = selectCustomer.get(reference.trim().toUpperCase(), normalizeEmail(email)) as
        Pick<Order, 'reference' | 'service' | 'receivedOn' | 'stage' | 'heldFrom' | 'stageSince'> | undefined;
      if (!order) throw new OrderError(404, 'We couldn’t find an order with that reference and email. Check both and try again.');
      return {
        reference: order.reference,
        service: order.service,
        stage: order.heldFrom ?? (order.stage === 'ON_HOLD' ? 'RECEIVED' : order.stage),
        paused: order.stage === 'ON_HOLD',
        receivedOn: order.receivedOn,
        updatedOn: order.stageSince,
      };
    },
    close() {
      db.close();
    },
  };
}
