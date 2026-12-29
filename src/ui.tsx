import { AlertCircle, Check, CircleAlert, Clock3, Pause, Send } from 'lucide-react';
import { DEADLINE_LABELS, STAGE_LABELS } from './model.ts';
import type { Deadline, OrderStage } from './model.ts';

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api' + path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.');
  return data;
}

export function post(body: unknown): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

export function dateLabel(date: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) {
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
}

export function historyTime(timestamp: string) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp));
}

export function Brand() {
  return <a className="brand" href="/" aria-label="PaperTrail home">
    <img src="/papertrail.svg" width="38" height="38" alt="" />
    <span>PaperTrail</span>
  </a>;
}

export function PaperArtwork({ className }: { className: string }) {
  return <div className={`paper-art ${className}`} aria-hidden="true">
    <div className="paper-figure">
      <div className="paper-stack">
        <span className="paper-rules" />
        <span className="paper-seal"><Check size={15} strokeWidth={1.5} /></span>
      </div>
      <Send className="paper-plane" strokeWidth={1.2} />
    </div>
  </div>;
}

export function StageBadge({ stage }: { stage: OrderStage }) {
  return <span className={`badge stage-${stage.toLowerCase()}`}>
    {stage === 'ON_HOLD' ? <Pause size={11} /> : <i aria-hidden="true" />}
    {STAGE_LABELS[stage]}
  </span>;
}

const deadlineIcons = { LATE: CircleAlert, AT_RISK: Clock3, ON_TRACK: Check, COMPLETE: Check };

export function DeadlineBadge({ deadline }: { deadline: Deadline }) {
  const Icon = deadlineIcons[deadline];
  return <span className={`badge deadline-${deadline.toLowerCase()}`}>
    <Icon size={12} aria-hidden="true" />{DEADLINE_LABELS[deadline]}
  </span>;
}

export function CustomerAvatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('');
  const color = [...initials].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 5;
  return <span className={`initials initials-${color}`} aria-hidden="true">{initials}</span>;
}

export function ErrorNotice({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="error-notice" role="alert">
    <AlertCircle size={17} />
    <span>{message}</span>
    {retry && <button className="text-button" type="button" onClick={retry}>Retry</button>}
  </div>;
}
