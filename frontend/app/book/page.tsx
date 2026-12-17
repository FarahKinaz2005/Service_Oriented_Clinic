'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { TokenBox } from '../../components/TokenBox';
import { api, authApi } from '../../lib/api';
import {
  type Appointment, decodeToken, nextDates, readToken, type Slot, SLOTS_WS_URL, weekDay,
} from '../../lib/booking';
import type { Doctor, MedicalService } from '../../lib/types';

type Ack<T> = ({ ok: true } & T) | { ok: false; error: string };

// CSR + REAL-TIME (WebSockets / socket.io): live slot locking.
// Why CSR: the page keeps an open WebSocket and the patient's token, and changes every second,
// so there is nothing useful to pre-render on the server.
// Flow: pick doctor + service + day -> "join" the room for that doctor/day -> click a slot -> "lock".
// Everyone else looking at the same day sees it turn amber at once; it is freed if you leave or wait 2 minutes.
export default function BookPage() {
  const [token, setToken] = useState<string | null>(null);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [services, setServices] = useState<MedicalService[]>([]);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<Record<string, Slot>>({});
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [notes, setNotes] = useState('');
  const [booking, setBooking] = useState(false);
  const [booked, setBooked] = useState<Appointment | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const socketRef = useRef<Socket | null>(null);

  const me = decodeToken(token);
  const doctor = doctors.find(d => d.id === doctorId) ?? null;

  // 1) Token, doctors, and ?doctorId=&serviceId= from the doctor profile link.
  useEffect(() => {
    setToken(readToken());
    const q = new URLSearchParams(window.location.search);
    const d = Number(q.get('doctorId'));
    const s = Number(q.get('serviceId'));
    if (d) setDoctorId(d);
    if (s) setServiceId(s);
    api<Doctor[]>('/doctors', { cache: 'no-store' }).then(setDoctors).catch(err => setError((err as Error).message));
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  // 2) Services offered by the chosen doctor (names and prices from M1).
  useEffect(() => {
    if (!doctor) { setServices([]); return; }
    Promise.all(doctor.serviceIds.map(id => api<MedicalService>(`/medical-services/${id}`, { cache: 'no-store' }).catch(() => null)))
      .then(list => {
        const ok = list.filter((s): s is MedicalService => !!s && s.active !== false);
        setServices(ok);
        setServiceId(prev => (prev && ok.some(s => s.id === prev) ? prev : ok[0]?.id ?? null));
      });
    setDate(prev => (prev && doctor.availableDays.includes(weekDay(prev)) ? prev : null));
  }, [doctor]);

  // 3) One socket per token. The token goes in the handshake so the server knows who locks what.
  useEffect(() => {
    const socket = io(`${SLOTS_WS_URL}/slots`, { auth: token ? { token } : {}, transports: ['websocket'], reconnectionAttempts: 3 });
    socketRef.current = socket;
    socket.on('connect', () => { setConnected(true); setError(''); });
    socket.on('disconnect', () => setConnected(false));
    // No WebSocket (e.g. Vercel): do not show an error, the REST polling below keeps the page working.
    socket.on('connect_error', () => setConnected(false));
    socket.on('auth:error', (msg: string) => setError(msg));
    // The server pushes every change for the room we joined.
    socket.on('slot:updated', (slot: Slot) => setSlots(prev => (prev[slot.id] ? { ...prev, [slot.id]: slot } : prev)));
    return () => { socket.disconnect(); socketRef.current = null; };
  }, [token]);

  // 4) Join the room for doctor + day (again after every reconnect).
  const join = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || !doctorId || !date) return;
    socket.emit('join', { doctorId, date }, (ack: Ack<{ slots: Slot[] }>) => {
      if (!ack.ok) { setError(ack.error); setSlots({}); return; }
      setSlots(Object.fromEntries(ack.slots.map(s => [s.id, s])));
      setError('');
    });
  }, [doctorId, date]);

  useEffect(() => {
    setSlots({});
    join();
    const socket = socketRef.current;
    socket?.on('connect', join);
    return () => { socket?.off('connect', join); };
  }, [join, token]);

  // 5) REST fallback: load the slots over HTTP and refresh every 3 s while the WebSocket is not connected.
  useEffect(() => {
    if (connected || !doctorId || !date) return;
    let stop = false;
    const load = () => api<Slot[]>(`/slots?doctorId=${doctorId}&date=${date}`, { cache: 'no-store' })
      .then(rows => { if (!stop) setSlots(Object.fromEntries(rows.map(s => [s.id, s]))); })
      .catch(err => { if (!stop) setError((err as Error).message); });
    load();
    const t = setInterval(load, 3000);
    return () => { stop = true; clearInterval(t); };
  }, [connected, doctorId, date]);

  const list = useMemo(() => Object.values(slots).sort((a, b) => a.start.localeCompare(b.start)), [slots]);
  const mine = list.find(s => s.status === 'locked' && me && s.lockedBy === me.sub) ?? null;
  const secondsLeft = mine?.lockExpiresAt ? Math.max(0, Math.round((Date.parse(mine.lockExpiresAt) - now) / 1000)) : 0;

  function clickSlot(slot: Slot) {
    setInfo(''); setError('');
    const socket = socketRef.current;
    if (!me) { setError('Save a patient token first (only logged-in patients can hold a slot).'); return; }
    const event = mine?.id === slot.id ? 'unlock' : 'lock';
    if (!socket || !connected) {
      // REST fallback (no WebSocket available)
      authApi<Slot>(`/slots/${slot.id}/${event}`, { method: 'POST', body: '{}' })
        .then(s => setSlots(prev => ({ ...prev, [s.id]: s })))
        .catch(err => setError((err as Error).message));
      return;
    }
    socket.emit(event, { slotId: slot.id }, (ack: Ack<{ slot: Slot | null }>) => {
      if (!ack.ok) setError(ack.error);
      else if (ack.slot) setSlots(prev => ({ ...prev, [ack.slot!.id]: ack.slot! }));
    });
  }

  async function confirm() {
    if (!mine || !doctorId || !serviceId) return;
    setBooking(true); setError('');
    try {
      const a = await authApi<Appointment>('/appointments', {
        method: 'POST',
        body: JSON.stringify({ doctorId, serviceId, slotId: mine.id, notes: notes.trim() || undefined }),
      });
      setBooked(a);
      setNotes('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBooking(false);
    }
  }

  const service = services.find(s => s.id === serviceId) ?? null;
  const workingDates = doctor ? nextDates(14).filter(d => doctor.availableDays.includes(weekDay(d))) : [];

  return (
    <>
      <div className="eyebrow">APPOINTMENTS + SCHEDULE-SLOTS <span className="render-tag">CSR · WEBSOCKET</span></div>
      <h1>Book an <span className="accent">appointment</span></h1>
      <p className="intro">Pick a slot and it is held for you for 2 minutes. Anyone else looking at the same day sees it as taken at once.</p>

      <TokenBox onChange={t => setToken(t || null)} />

      {booked ? (
        <section className="panel summary">
          <h2>Appointment #{booked.id} booked</h2>
          <p>{booked.serviceName} with {booked.doctorName} on {booked.date} at {booked.start}. Price {booked.price.toLocaleString()} EGP.</p>
          <p className="muted">Status: waiting for payment. It is confirmed when the payment goes through.</p>
          <div className="row">
            <Link href={`/checkout/${booked.id}`}><button>Pay now →</button></Link>
            <Link href="/appointments"><button className="secondary">My appointments</button></Link>
            <button className="secondary" onClick={() => { setBooked(null); join(); }}>Book another</button>
          </div>
        </section>
      ) : (
        <div className="two-column">
          <section className="panel">
            <h2>1. Doctor and service</h2>
            <form onSubmit={e => e.preventDefault()}>
              <label>Doctor
                <select value={doctorId ?? ''} onChange={e => setDoctorId(Number(e.target.value) || null)}>
                  <option value="">Choose a doctor</option>
                  {doctors.map(d => <option key={d.id} value={d.id}>{d.name} · {d.specialty}</option>)}
                </select>
              </label>
              <label>Service
                <select value={serviceId ?? ''} onChange={e => setServiceId(Number(e.target.value) || null)} disabled={!services.length}>
                  {!services.length && <option value="">—</option>}
                  {services.map(s => <option key={s.id} value={s.id}>{s.name} · {s.price.toLocaleString()} EGP · {s.durationMinutes} min</option>)}
                </select>
              </label>
              {doctor && <p className="muted">Works {doctor.availableDays.join(', ')} · {doctor.workingHours.start}–{doctor.workingHours.end}</p>}
            </form>

            {mine && (
              <div className="summary">
                <b>Your slot: {mine.date} at {mine.start}</b>
                <p className="muted">Held for you for {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}</p>
                <label>Notes for the doctor (optional)
                  <input value={notes} maxLength={500} onChange={e => setNotes(e.target.value)} />
                </label>
                <p />
                <button onClick={confirm} disabled={booking || !service}>
                  {booking ? 'Booking…' : `Confirm booking${service ? ` · ${service.price.toLocaleString()} EGP` : ''}`}
                </button>
              </div>
            )}
          </section>

          <section className="panel">
            <div className="section-head">
              <h2>2. Day and time</h2>
              <span className={`status ${connected ? 'online' : ''}`}>{connected ? '● Live' : '○ Auto-refresh (HTTP)'}</span>
            </div>
            {!doctor ? <p className="muted">Choose a doctor first.</p> : (
              <>
                <div className="days">
                  {workingDates.map(d => (
                    <button key={d} className={d === date ? 'active' : 'secondary'} onClick={() => setDate(d)}>
                      {weekDay(d)} {d.slice(8)}/{d.slice(5, 7)}
                    </button>
                  ))}
                </div>
                <div className="legend">
                  <span><i className="slot free" />Free</span><span><i className="slot mine" />Yours</span>
                  <span><i className="slot locked" />Someone is booking</span><span><i className="slot booked" />Booked</span>
                </div>
                {!date ? <p className="muted">Choose a day.</p> : !list.length ? <p className="muted">Loading slots…</p> : (
                  <div className="slot-grid">
                    {list.map(s => {
                      const past = Date.parse(s.startsAt) <= now;
                      const isMine = mine?.id === s.id;
                      const cls = past ? 'past' : isMine ? 'mine' : s.status;
                      const label = past ? 'Passed' : isMine ? `Yours · ${secondsLeft}s` : s.status === 'free' ? 'Free' : s.status === 'locked' ? 'Being booked' : 'Booked';
                      return (
                        <button key={s.id} className={`slot ${cls}`} disabled={past || (!isMine && s.status !== 'free')} onClick={() => clickSlot(s)}>
                          <b>{s.start}</b><small>{label}</small>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {info && <p className="note">{info}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
