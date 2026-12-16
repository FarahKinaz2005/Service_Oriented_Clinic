'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { TicketStatusBadge } from '../../../components/TicketStatusBadge';
import { authApi } from '../../../lib/api';
import type { Ticket, TicketMessage, TicketStatus, WaitResponse } from '../../../lib/m5-types';
import { readTokenUser, type TokenUser } from '../../../lib/token';

// CSR + REAL-TIME (HTTP long polling).
// The browser calls GET /tickets/:id/wait?after=<last message id>&status=<known status>.
// The server keeps that request OPEN until a new message arrives or the status changes (then answers at once),
// or until ~25 s pass (then answers { changed: false }). Either way the browser immediately asks again,
// so there is always one request waiting. A reply shows up about 1 s after the admin sends it.
// Why long polling: a patient waits for ONE reply that may come in seconds or hours. Short polling would
// send hundreds of empty requests; long polling sends one every 25 s while idle and still feels instant.
export default function TicketPage() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const [user, setUser] = useState<TokenUser | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [status, setStatus] = useState<TicketStatus>('open');
  const [newIds, setNewIds] = useState<number[]>([]);
  const [polls, setPolls] = useState(0);
  const [listening, setListening] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const lastId = useRef(0);
  const knownStatus = useRef<TicketStatus>('open');
  const logRef = useRef<HTMLDivElement>(null);

  // Adds messages we have not seen yet (our own message can come back from both POST and /wait).
  function merge(incoming: TicketMessage[], highlight: boolean) {
    if (!incoming.length) return;
    setMessages(prev => {
      const seen = new Set(prev.map(m => m.id));
      const fresh = incoming.filter(m => !seen.has(m.id));
      if (highlight && fresh.length) setNewIds(fresh.map(m => m.id));
      return [...prev, ...fresh].sort((a, b) => a.id - b.id);
    });
    lastId.current = Math.max(lastId.current, ...incoming.map(m => m.id));
  }

  useEffect(() => {
    setUser(readTokenUser());
    if (!/^\d+$/.test(ticketId)) { setError('Invalid ticket id'); return; }

    const controller = new AbortController();
    let stopped = false;

    async function run() {
      // 1. Normal request: load the whole ticket once.
      try {
        const t = await authApi<Ticket>(`/tickets/${ticketId}`, { signal: controller.signal });
        setTicket(t); setStatus(t.status); knownStatus.current = t.status;
        merge(t.messages, false);
      } catch (err) {
        if (!controller.signal.aborted) setError((err as Error).message);
        return;
      }

      // 2. Long-polling loop: one open request at a time, re-opened as soon as it returns.
      while (!stopped) {
        try {
          setListening(true);
          const r = await authApi<WaitResponse>(
            `/tickets/${ticketId}/wait?after=${lastId.current}&status=${knownStatus.current}`,
            { signal: controller.signal },
          );
          setPolls(n => n + 1);
          setError('');
          if (r.changed) {
            merge(r.messages, true);
            setStatus(r.status); knownStatus.current = r.status;
          }
        } catch (err) {
          if (controller.signal.aborted) return;
          setListening(false);
          setError(`${(err as Error).message}. Retrying in 3 s…`);
          await new Promise(res => setTimeout(res, 3000)); // back off, do not hammer a failing server
        }
      }
    }

    void run();
    return () => { stopped = true; controller.abort(); setListening(false); };
  }, [ticketId]);

  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [messages]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      const t = await authApi<Ticket>(`/tickets/${ticketId}/messages`, { method: 'POST', body: JSON.stringify({ text }) });
      setText('');
      merge(t.messages, false);
      setStatus(t.status); knownStatus.current = t.status;
    } catch (err) { setError((err as Error).message); }
  }

  async function changeStatus(next: TicketStatus) {
    try {
      const t = await authApi<Ticket>(`/tickets/${ticketId}/status`, { method: 'PATCH', body: JSON.stringify({ status: next }) });
      setStatus(t.status); knownStatus.current = t.status;
    } catch (err) { setError((err as Error).message); }
  }

  const mine = (m: TicketMessage) => (user?.role === 'admin' ? m.from === 'admin' : m.from === 'patient');

  return (
    <>
      <div className="eyebrow">SUPPORT-TICKETS-SERVICE <span className="render-tag">CSR · LONG POLLING</span></div>
      <h1>{ticket ? <>#{ticket.id} <span className="accent">{ticket.subject}</span></> : 'Ticket'}</h1>
      {ticket && <p className="intro">{ticket.category} · opened by {ticket.patientName} on {new Date(ticket.createdAt).toLocaleString('en-GB')}</p>}

      <section className="panel chat">
        <div className="section-head">
          <TicketStatusBadge status={status} />
          <span className={`status ${listening ? 'online' : ''}`}>
            {listening ? `Waiting for new messages · long poll #${polls + 1} open` : 'Not connected'}
          </span>
        </div>
        <div className="chat-log" ref={logRef}>
          {messages.map(m => (
            <div key={m.id} className={`msg ${mine(m) ? 'mine' : ''} ${newIds.includes(m.id) ? 'flash' : ''}`}>
              <b>{m.authorName}{m.from === 'admin' ? ' · Clinic' : ''}</b>
              {m.text}
              <small className="muted" style={{ display: 'block', marginTop: 4 }}>{new Date(m.createdAt).toLocaleTimeString('en-GB')}</small>
            </div>
          ))}
          {status === 'open' && user?.role === 'patient' && <div className="msg system">The clinic will reply here. You can leave this page open.</div>}
          {status === 'closed' && <div className="msg system">This ticket is closed.</div>}
        </div>
        {status !== 'closed' && (
          <form className="chat-form" onSubmit={send}>
            <input value={text} onChange={e => setText(e.target.value)} placeholder={user?.role === 'admin' ? 'Reply to the patient…' : 'Add a message…'} maxLength={2000} />
            <button>Send</button>
          </form>
        )}
        <div className="row" style={{ marginTop: 12 }}>
          {status !== 'closed' && <button className="secondary" onClick={() => void changeStatus('closed')}>Close ticket</button>}
          {status === 'closed' && user?.role === 'admin' && <button className="secondary" onClick={() => void changeStatus('open')}>Reopen</button>}
        </div>
      </section>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="note"><Link href="/support">← All tickets</Link></p>
    </>
  );
}
