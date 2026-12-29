export const STAGES = ['RECEIVED', 'DOCS_CHECKED', 'SUBMITTED', 'ISSUED', 'DELIVERED'] as const;
export type Stage = typeof STAGES[number];
export type OrderStage = Stage | 'ON_HOLD';

export const STAGE_LABELS: Record<OrderStage, string> = {
  RECEIVED: 'Received',
  DOCS_CHECKED: 'Documents checked',
  SUBMITTED: 'Submitted',
  ISSUED: 'Issued',
  DELIVERED: 'Delivered',
  ON_HOLD: 'On hold',
};

export const SERVICES = {
  POLICE_CERT: { label: 'Police certificate', days: 10 },
  APOSTILLE: { label: 'Apostille', days: 7 },
  FINGERPRINT: { label: 'Fingerprinting', days: 3 },
} as const;

export type Service = keyof typeof SERVICES;
export type Deadline = 'LATE' | 'AT_RISK' | 'ON_TRACK' | 'COMPLETE';
export type Action = 'advance' | 'hold' | 'resume';

export const DEADLINE_LABELS: Record<Deadline, string> = {
  LATE: 'Late',
  AT_RISK: 'At risk',
  ON_TRACK: 'On track',
  COMPLETE: 'Complete',
};

export interface Order {
  reference: string;
  customerName: string;
  email: string;
  service: Service;
  receivedOn: string;
  stage: OrderStage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: Exclude<Stage, 'DELIVERED'> | null;
  holdReason: string | null;
  version: number;
}

export interface ListOrder extends Order {
  dueOn: string;
  deadline: Deadline;
}

export interface HistoryEntry {
  id: number;
  action: Action;
  fromStage: OrderStage;
  toStage: OrderStage;
  actor: string;
  occurredAt: string;
  reason: string | null;
}

export interface OrderDetail {
  order: ListOrder;
  history: HistoryEntry[];
}

export interface PriorityOrder {
  reference: string;
  reason: string;
  focusOn: string;
}

export interface Workspace {
  today: string;
  orders: ListOrder[];
  priority: PriorityOrder[];
}

export const CUSTOMER_STEPS: Record<Stage, { label: string; description: string }> = {
  RECEIVED: { label: 'Order received', description: 'We have your order and will review your documents next.' },
  DOCS_CHECKED: { label: 'Documents reviewed', description: 'We’ve reviewed your documents and are preparing your submission.' },
  SUBMITTED: { label: 'Application submitted', description: 'We’ve sent your application to the authority that processes it.' },
  ISSUED: { label: 'Document ready', description: 'Your document has been issued. We’re preparing it for delivery.' },
  DELIVERED: { label: 'Document delivered', description: 'Your document has been delivered and your order is complete.' },
};

export interface CustomerStatus {
  reference: string;
  service: Service;
  stage: Stage;
  paused: boolean;
  receivedOn: string;
  updatedOn: string;
}

export function nextStage(stage: OrderStage): Stage | undefined {
  return stage === 'ON_HOLD' ? undefined : STAGES[STAGES.indexOf(stage) + 1];
}
