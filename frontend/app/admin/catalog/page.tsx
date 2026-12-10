'use client';
import { FormEvent, useEffect, useState } from 'react';
import { StatusBadge } from '../../../components/StatusBadge';
import { api, authApi } from '../../../lib/api';
import type { Doctor, DoctorStatus, MedicalService } from '../../../lib/types';

const DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

// CSR: rendered in the browser only.
// Why: it is a private admin dashboard (needs the JWT from localStorage), it is interactive,
// and it should never be cached or indexed.
export default function AdminCatalogPage() {
  const [token, setToken] = useState('');
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [services, setServices] = useState<MedicalService[]>([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  // new service form
  const [sName, setSName] = useState('');
  const [sCategory, setSCategory] = useState('');
  const [sPrice, setSPrice] = useState('');
  const [sDuration, setSDuration] = useState('30');

  // new doctor form
  const [dName, setDName] = useState('');
  const [dSpecialty, setDSpecialty] = useState('');
  const [dYears, setDYears] = useState('1');
  const [dDays, setDDays] = useState<string[]>(['Sun']);
  const [dStart, setDStart] = useState('10:00');
  const [dEnd, setDEnd] = useState('16:00');
  const [dServices, setDServices] = useState<number[]>([]);

  useEffect(() => { setToken(localStorage.getItem('token') ?? ''); void load(); }, []);

  async function load() {
    try {
      const [d, s] = await Promise.all([
        api<Doctor[]>('/doctors', { cache: 'no-store' }),
        api<MedicalService[]>('/medical-services?all=true', { cache: 'no-store' }),
      ]);
      setDoctors(d); setServices(s); setError('');
    } catch (err) { setError((err as Error).message); }
  }

  async function run(action: () => Promise<unknown>, ok: string) {
    setMsg(''); setError('');
    try { await action(); setMsg(ok); await load(); }
    catch (err) { setError((err as Error).message); }
  }

  function saveToken() {
    localStorage.setItem('token', token.trim());
    setMsg('Token saved.');
  }

  async function addService(e: FormEvent) {
    e.preventDefault();
    await run(() => authApi('/medical-services', {
      method: 'POST',
      body: JSON.stringify({ name: sName, category: sCategory, price: Number(sPrice), durationMinutes: Number(sDuration) }),
    }), 'Service added.');
    setSName(''); setSPrice('');
  }

  async function addDoctor(e: FormEvent) {
    e.preventDefault();
    await run(() => authApi('/doctors', {
      method: 'POST',
      body: JSON.stringify({
        name: dName, specialty: dSpecialty, experienceYears: Number(dYears),
        serviceIds: dServices, availableDays: dDays, workingHours: { start: dStart, end: dEnd },
      }),
    }), 'Doctor added.');
    setDName('');
  }

  const setStatus = (id: number, status: DoctorStatus) =>
    run(() => authApi(`/doctors/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }), `Doctor ${id} is now ${status}.`);
  const removeDoctor = (id: number) => run(() => authApi(`/doctors/${id}`, { method: 'DELETE' }), 'Doctor deleted.');
  const toggleService = (s: MedicalService) =>
    run(() => authApi(`/medical-services/${s.id}`, { method: 'PATCH', body: JSON.stringify({ active: !s.active }) }), 'Service updated.');

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);

  return (
    <>
      <div className="eyebrow">ADMIN · DOCTORS + MEDICAL SERVICES <span className="render-tag">CSR</span></div>
      <h1>Catalog admin</h1>

      <section className="panel">
        <h2>Access token</h2>
        <p className="muted">Log in as admin (Auth Service) or paste a token from <code>scripts/make-dev-token.mjs</code>.</p>
        <textarea value={token} onChange={e => setToken(e.target.value)} placeholder="eyJhbGciOi..." />
        <div className="row" style={{ marginTop: 10 }}><button onClick={saveToken}>Save token</button></div>
      </section>

      {msg && <p className="note">{msg}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      <div className="two-column">
        <section className="panel">
          <h2>Add doctor</h2>
          <form onSubmit={addDoctor}>
            <label>Name<input required value={dName} onChange={e => setDName(e.target.value)} placeholder="Dr. Nour Ali" /></label>
            <label>Specialty<input required value={dSpecialty} onChange={e => setDSpecialty(e.target.value)} placeholder="Dentistry" /></label>
            <label>Experience (years)<input type="number" min={0} value={dYears} onChange={e => setDYears(e.target.value)} /></label>
            <label>Days
              <div className="row">{DAYS.map(d => (
                <button type="button" key={d} className={dDays.includes(d) ? '' : 'secondary'} onClick={() => setDDays(x => toggle(x, d))}>{d}</button>
              ))}</div>
            </label>
            <div className="row">
              <label>From<input type="time" value={dStart} onChange={e => setDStart(e.target.value)} /></label>
              <label>To<input type="time" value={dEnd} onChange={e => setDEnd(e.target.value)} /></label>
            </div>
            <label>Services
              <div className="row">{services.filter(s => s.active).map(s => (
                <button type="button" key={s.id} className={dServices.includes(s.id) ? '' : 'secondary'} onClick={() => setDServices(x => toggle(x, s.id))}>{s.name}</button>
              ))}</div>
            </label>
            <button>Add doctor</button>
          </form>
        </section>

        <section className="panel">
          <div className="section-head"><h2>Doctors</h2><button className="secondary" onClick={load}>Refresh</button></div>
          <ul className="items">
            {doctors.map(d => (
              <li key={d.id}>
                <div><strong>{d.name}</strong><small>#{d.id} · {d.specialty}</small><StatusBadge status={d.status} /></div>
                <div className="actions">
                  {(['available', 'busy', 'offline'] as DoctorStatus[]).map(s => (
                    <button key={s} className="secondary" disabled={d.status === s} onClick={() => setStatus(d.id, s)}>{s}</button>
                  ))}
                  <button className="danger" onClick={() => removeDoctor(d.id)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="two-column">
        <section className="panel">
          <h2>Add service</h2>
          <form onSubmit={addService}>
            <label>Name<input required value={sName} onChange={e => setSName(e.target.value)} placeholder="Root canal" /></label>
            <label>Category<input required value={sCategory} onChange={e => setSCategory(e.target.value)} placeholder="Dental" /></label>
            <label>Price (EGP)<input required type="number" min={0} value={sPrice} onChange={e => setSPrice(e.target.value)} /></label>
            <label>Duration (min)<input required type="number" min={5} value={sDuration} onChange={e => setSDuration(e.target.value)} /></label>
            <button>Add service</button>
          </form>
        </section>
        <section className="panel">
          <h2>Services</h2>
          <ul className="items">
            {services.map(s => (
              <li key={s.id}>
                <div><strong>{s.name}</strong><small>#{s.id} · {s.category} · {s.price} EGP · {s.active ? 'active' : 'hidden'}</small></div>
                <button className="secondary" onClick={() => toggleService(s)}>{s.active ? 'Hide' : 'Show'}</button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
