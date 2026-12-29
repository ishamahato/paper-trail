import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import express from 'express';
import { TODAY } from './config.ts';
import { createApi } from './index.ts';
import { addWorkingDays, describeOrder, rankOrders } from './rules.ts';
import { openStore } from './store.ts';
import type { Order } from '../src/model.ts';

const today = '2027-01-11';

test('working days exclude receipt day and weekends', () => {
  assert.equal(addWorkingDays('2027-01-08', 3), '2027-01-13');
  assert.equal(addWorkingDays('2027-01-02', 10), '2027-01-15');
  assert.equal(addWorkingDays('2026-12-31', 7), '2027-01-11');
});

test('the demo computes overdue, at-risk, held, and delivered orders correctly', () => {
  const store = openStore(':memory:', today);
  try {
    const { orders } = store.workspace();
    assert.equal(orders.length, 12);
    assert.deepEqual(orders.filter(order => order.deadline === 'LATE').map(order => order.reference),
      ['PT-1001', 'PT-1009', 'PT-1010', 'PT-1012']);
    assert.deepEqual(orders.filter(order => order.deadline === 'AT_RISK').map(order => order.reference),
      ['PT-1002', 'PT-1003', 'PT-1007', 'PT-1008']);
    assert.equal(store.detail('PT-1005').order.deadline, 'COMPLETE');
    assert.equal(store.detail('PT-1009').order.holdReason, null);
  } finally {
    store.close();
  }
});

test('priority uses requested dates, preserves separate references, and caps the queue at ten', () => {
  const store = openStore(':memory:', today);
  try {
    const { orders, priority } = store.workspace();
    assert.deepEqual(priority.map(order => order.reference),
      ['PT-1001', 'PT-1010', 'PT-1012', 'PT-1002', 'PT-1003', 'PT-1007', 'PT-1008', 'PT-1011', 'PT-1006']);
    assert.equal(priority.find(order => order.reference === 'PT-1011')?.focusOn, '2027-01-14');
    const base = orders[0];
    const extras = Array.from({ length: 12 }, (_, index) => describeOrder({
      ...base, reference: `TEST-${String(index).padStart(2, '0')}`, receivedOn: '2027-01-08', neededBy: null,
    } satisfies Order, today));
    assert.deepEqual(rankOrders(extras, today).map(order => order.reference), extras.slice(0, 10).map(order => order.reference));
  } finally {
    store.close();
  }
});

test('SQLite keeps stage changes and audit history after the app restarts', () => {
  const folder = mkdtempSync(join(tmpdir(), 'papertrail-test-'));
  const path = join(folder, 'orders.sqlite');
  const first = openStore(path, today);
  try {
    first.change('PT-1003', { version: 0, action: 'hold', actor: 'Alex', reason: 'Awaiting documents' });
  } finally {
    first.close();
  }
  const reopened = openStore(path, today);
  try {
    const { order, history } = reopened.detail('PT-1003');
    assert.equal(order.stage, 'ON_HOLD');
    assert.equal(order.heldFrom, 'RECEIVED');
    assert.equal(history.length, 1);
    assert.equal(history[0].reason, 'Awaiting documents');
  } finally {
    reopened.close();
    rmSync(folder, { recursive: true });
  }
});

test('HTTP enforces workflow rules and limits customer lookup to public fields', async () => {
  const store = openStore(':memory:', TODAY);
  const app = express();
  app.use('/api', createApi(store));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}/api`;
  const send = (route: string, body: object) => fetch(base + route, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const change = (reference: string, body: object) => send(`/orders/${reference}/actions`, body);
  const actor = '  Alex  ';
  try {
    assert.equal((await change('PT-1003', { version: 0, action: 'deliver', actor })).status, 400);
    assert.equal((await change('PT-1003', { version: 0, action: 'advance', actor, toStage: 'DELIVERED' })).status, 400);
    assert.equal((await change('PT-1003', { version: 0, action: 'hold', actor, reason: ' ' })).status, 400);
    assert.equal((await change('PT-1005', { version: 0, action: 'hold', actor, reason: 'Review' })).status, 409);
    assert.equal((await change('PT-1005', { version: 0, action: 'advance', actor })).status, 409);
    assert.equal((await change('PT-1003', { version: 0, action: 'resume', actor })).status, 409);
    const hold = await change('PT-1003', { version: 0, action: 'hold', actor, reason: 'Missing scan' });
    assert.equal(hold.status, 200);
    assert.equal((await hold.json()).order.stage, 'ON_HOLD');
    assert.equal((await change('PT-1003', { version: 1, action: 'advance', actor })).status, 409);

    const tracked = await send('/track', { reference: ' pt-1003 ', email: '  MEI.TANAKA@example.com  ' });
    assert.equal(tracked.status, 200);
    assert.equal(tracked.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(await tracked.json(), {
      reference: 'PT-1003', service: 'FINGERPRINT', stage: 'RECEIVED',
      paused: true, receivedOn: '2027-01-07', updatedOn: TODAY,
    });
    assert.equal((await send('/track', { reference: 'PT-1003', email: 'wrong@example.com' })).status, 404);

    const resumed = await change('PT-1003', { version: 1, action: 'resume', actor });
    assert.equal((await resumed.json()).order.stage, 'RECEIVED');
    const results = await Promise.all(Array.from({ length: 2 }, () =>
      change('PT-1003', { version: 2, action: 'advance', actor }),
    ));
    assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
    const audit = store.detail('PT-1003');
    assert.equal(audit.order.stage, 'DOCS_CHECKED');
    assert.deepEqual(audit.history.map(entry => [entry.action, entry.actor]), [['advance', 'Alex'], ['resume', 'Alex'], ['hold', 'Alex']]);
    assert.ok(audit.history.every(entry => Number.isFinite(Date.parse(entry.occurredAt))));
    assert.equal((await change('PT-1009', { version: 0, action: 'resume', actor })).status, 200);
    assert.equal(store.detail('PT-1009').order.stage, 'DOCS_CHECKED');
  } finally {
    server.close();
    await once(server, 'close');
    store.close();
  }
});
