'use client';
import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { TicketStatusBadge } from '../../components/TicketStatusBadge';
import { authApi } from '../../lib/api';
import type { Ticket, TicketSummary } from '../../lib/m5-types';
import { readTokenUser, type TokenUser } from '../../lib/token';

const CATEGORIES = ['Booking', 'Payments', 'Pharmacy', 'Technical', 'Other'];

// CSR: rendered in the browser only.
// Why: it is private (needs the JWT from localStorage), different for every user, and interactive.
// A patient sees their own tickets and can open a new one; an admin sees every ticket.
export default function SupportPage() {
  const [token, setToken] = useState('');
  const [user, setUser] = useState<TokenUser | null>(null);
  const [tickets, setTickets] = useState<TicketSummary[]>([]);
  const [filter, setFilter] = useState('');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    setToken(localStorage.getItem('token') ?? '');
    setUser(readTokenUser());
  }, []);

  useEffect(() => { if (user) void load(); }, [user, filter]);

  async function load() {
    try {
      setTickets(await authApi<TicketSummary[]>(`/tickets${filter ? `?status=${filter}` : ''}`));
      setError('');
    } catch (err) { setError((err as Error).message); }
  }

  function saveToken() {
    localStorage.setItem('token', token.trim());
    setUser(readTokenUser());
    setMsg('Token saved.');
  }

  async function createTicket(e: FormEvent) {
    e.preventDefault();
    setError(''); setMsg('');
    try {
      const t = await authApi<Ticket>('/tickets', { method: 'POST', body: JSON.stringify({ subject, category, message }) });
      setSubject(''); setMessage('');
      setMsg(`Ticket #${t.id} created.`);
      await load();
    } catch (err) { setError((err as Error).message); }
  }

  const isAdmin = user?.role === 'admin';

  return (
    <>
      <div className="eyebrow">SUPPORT-TICKETS-SERVICE <span className="render-tag">CSR</span></div>
      <h1>{isAdmin ? <>Support <span className="accent">inbox</span></> : <>How can we <span className="accent">help?</span></>}</h1>
      <p className="intro">
        {user ? <>Signed in as <b>{user.name ?? `user ${user.sub}`}</b> ({user.role}).</> : 'Paste a token to continue.'}{' '}
        Check the <Link href="/faq" className="accent">FAQ</Link> first, it may already have your answer.
      </p>

      <div className="two-column">
        <section className="panel">
          <h2>Token</h2>
          <form onSubmit={e => { e.preventDefault(); saveToken(); }}>
            <label>JWT (patient or admin)
              <input value={token} onChange={e => setToken(e.target.value)} placeholder="eyJhbGciOi..." />
            </label>
            <button className="secondary">Save token</button>
          </form>

          {user?.role === 'patient' && (
            <>
              <h2 style={{ marginTop: 28 }}>New ticket</h2>
              <form onSubmit={createTicket}>
                <label>Subject<input value={subject} onChange={e => setSubject(e.target.value)} required maxLength={120} /></label>
                <label>Category
                  <select value={category} onChange={e => setCategory(e.target.value)}>
                    {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label>Message<textarea value={message} onChange={e => setMessage(e.target.value)} required maxLength={2000} /></label>
                <button>Send ticket</button>
              </form>
            </>
          )}
        </section>

        <section className="panel">
          <div className="section-head">
            <h2>{isAdmin ? 'All tickets' : 'My tickets'}</h2>
            <div className="row">
              <select value={filter} onChange={e => setFilter(e.target.value)} style={{ width: 'auto', marginBottom: 12 }}>
                <option value="">All</option><option value="open">Waiting</option><option value="answered">Answered</option><option value="closed">Closed</option>
              </select>
              <button className="secondary" onClick={() => void load()} disabled={!user}>Refresh</button>
            </div>
          </div>
          {tickets.length ? (
            <ul className="items">
              {tickets.map(t => (
                <li key={t.id}>
                  <div>
                    <Link href={`/support/${t.id}`}><strong>#{t.id} · {t.subject}</strong></Link>
                    <small>{t.category}{isAdmin ? ` · ${t.patientName}` : ''} · last message {new Date(t.lastMessageAt).toLocaleString('en-GB')}</small>
                  </div>
                  <TicketStatusBadge status={t.status} />
                </li>
              ))}
            </ul>
          ) : <p className="muted">{user ? 'No tickets yet.' : 'Save a token to see tickets.'}</p>}
        </section>
      </div>
      {msg && <p className="note">{msg}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
