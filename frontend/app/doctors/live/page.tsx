'use client';
import { useEffect, useRef, useState } from 'react';
import { StatusBadge } from '../../../components/StatusBadge';
import { api } from '../../../lib/api';
import type { StatusBoard, StatusItem } from '../../../lib/types';

const POLL_MS = 5000;

// CSR + REAL-TIME (HTTP short polling).
// The browser asks GET /doctors/status every 5 seconds. The first request gets every doctor;
// after that it sends ?since=<serverTime of last answer> and gets only the doctors that changed.
// Why short polling: status changes a few times an hour, a 5 s delay is fine, it is plain HTTP,
// and it works on Vercel serverless (no open connection to keep alive).
export default function LiveStatusPage() {
  const [doctors, setDoctors] = useState<Record<number, StatusItem>>({});
  const [flashIds, setFlashIds] = useState<number[]>([]);
  const [lastPoll, setLastPoll] = useState<string>('');
  const [polls, setPolls] = useState(0);
  const [error, setError] = useState('');
  const [paused, setPaused] = useState(false);
  const since = useRef<string | null>(null);

  useEffect(() => {
    if (paused) return;
    let cancelled = false;

    async function poll() {
      try {
        const q = since.current ? `?since=${encodeURIComponent(since.current)}` : '';
        const board = await api<StatusBoard>(`/doctors/status${q}`, { cache: 'no-store' });
        if (cancelled) return;
        const isFirst = since.current === null;
        since.current = board.serverTime;
        if (board.items.length) {
          setDoctors(prev => {
            const next = { ...prev };
            for (const item of board.items) next[item.id] = item;
            return next;
          });
          if (!isFirst) setFlashIds(board.items.map(i => i.id));
        }
        setLastPoll(new Date(board.serverTime).toLocaleTimeString('en-GB'));
        setPolls(n => n + 1);
        setError('');
      } catch (err) {
        if (!cancelled) setError((err as Error).message);
      }
    }

    void poll();
    const timer = setInterval(poll, POLL_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [paused]);

  const list = Object.values(doctors).sort((a, b) => a.id - b.id);
  const available = list.filter(d => d.status === 'available').length;

  return (
    <>
      <div className="eyebrow">DOCTORS-SERVICE <span className="render-tag">CSR · SHORT POLLING {POLL_MS / 1000}s</span></div>
      <h1>Who is available <span className="accent">right now</span></h1>
      <p className="intro">{available} of {list.length} doctors available. Change a status from the Admin page and watch it update here.</p>

      <section className="panel">
        <div className="section-head">
          <h2>Live board</h2>
          <div className="row">
            <span className={`status ${paused ? '' : 'online'}`}>{paused ? 'Paused' : `Polling · last ${lastPoll || '—'} · #${polls}`}</span>
            <button className="secondary" onClick={() => setPaused(p => !p)}>{paused ? 'Resume' : 'Pause'}</button>
          </div>
        </div>
        {list.length ? (
          <ul className="items">
            {list.map(d => (
              <li key={`${d.id}-${d.statusUpdatedAt}`} className={flashIds.includes(d.id) ? 'flash' : ''}>
                <div><strong>{d.name}</strong><small>{d.specialty} · updated {new Date(d.statusUpdatedAt).toLocaleTimeString('en-GB')}</small></div>
                <StatusBadge status={d.status} />
              </li>
            ))}
          </ul>
        ) : <p className="muted">Loading…</p>}
      </section>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
