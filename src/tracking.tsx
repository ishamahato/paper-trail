import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Hash, Mail, Pause, ScanSearch } from 'lucide-react';
import { CUSTOMER_STEPS, SERVICES, STAGES } from './model.ts';
import type { CustomerStatus } from './model.ts';
import { Brand, ErrorNotice, PaperArtwork, api, dateLabel, post } from './ui.tsx';

export function TrackingPage() {
  const [reference, setReference] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CustomerStatus>();
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const referenceInput = useRef<HTMLInputElement>(null);

  useEffect(() => { document.title = 'Track your order · PaperTrail'; }, []);
  useEffect(() => { if (result) resultHeading.current?.focus(); }, [result]);

  async function track(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      setResult(await api<CustomerStatus>('/track', post({ reference, email })));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'We couldn’t look up your order. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setResult(undefined);
    setReference('');
    setEmail('');
    requestAnimationFrame(() => referenceInput.current?.focus());
  }

  const current = result ? STAGES.indexOf(result.stage) : -1;

  return <div className="tracking-page">
    <header className="tracking-header"><Brand /><a className="button button-outline" href="/"><ArrowLeft size={16} /> Operations workspace</a></header>
    <main className="tracking-layout">
      <section className="tracking-hero">
        <PaperArtwork className="tracking-art" />
        <div className="tracking-hero-copy">
          <span className="tracking-hero-icon"><ScanSearch size={23} /></span>
          <h1>Track your<br />document order.</h1>
          <p>See where your order stands, from the first review to delivery.</p>
        </div>
      </section>
      <section className="panel tracking-card">
        {!result ? <>
          <h2>Find your order</h2>
          <p>Enter the reference and email address from your order confirmation.</p>
          <form className="tracking-form" onSubmit={track}>
            <label className="field-label">Order reference<span className="input-with-icon"><Hash size={17} /><input ref={referenceInput} type="text" autoCapitalize="characters" spellCheck={false} value={reference} onChange={event => setReference(event.target.value)} placeholder="e.g. PT-1003" required maxLength={80} /></span></label>
            <label className="field-label">Email address<span className="input-with-icon"><Mail size={16} /><input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" required maxLength={254} /></span></label>
            {error && <ErrorNotice message={error} />}
            <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Finding your order…' : 'Track my order'} <ArrowRight size={17} /></button>
          </form>
        </> : <>
          <div className="tracking-result-ref">{result.reference} <span>·</span> {SERVICES[result.service].label}</div>
          <h2 tabIndex={-1} ref={resultHeading}>{result.paused ? 'Your order is paused' : CUSTOMER_STEPS[result.stage].label}</h2>
          <p>{result.paused ? 'Work on your order is temporarily paused. If we need anything from you, we’ll reach out.' : CUSTOMER_STEPS[result.stage].description}</p>
          <ol className="tracking-timeline" aria-label="Order progress">
            {STAGES.map((stage, index) => <li key={stage} aria-current={index === current ? 'step' : undefined} className={index < current ? 'done' : index === current ? 'current' : ''}>
              <span>{index < current || (index === current && stage === 'DELIVERED') ? <Check size={14} /> : index === current && result.paused ? <Pause size={14} /> : index + 1}</span>
              {CUSTOMER_STEPS[stage].label}
            </li>)}
          </ol>
          <p className="tracking-updated">Last updated <time dateTime={result.updatedOn}>{dateLabel(result.updatedOn)}</time></p>
          <button className="button button-outline" type="button" onClick={reset}><ArrowLeft size={16} /> Track another order</button>
        </>}
      </section>
    </main>
  </div>;
}
