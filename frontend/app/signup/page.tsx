'use client';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { api } from '../../lib/api';
import type { AuthResponse } from '../../lib/auth';
import { saveToken } from '../../lib/booking';

// CSR: public sign-up. It always creates a PATIENT account; doctors and admins are created by an admin.
export default function SignupPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<AuthResponse | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setError('The two passwords are not the same'); return; }
    setLoading(true);
    try {
      const res = await api<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }), cache: 'no-store' });
      saveToken(res.token); // signed in right away
      setDone(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="eyebrow">AUTH SERVICE <span className="render-tag">CSR</span></div>
      <h1>Create an <span className="accent">account</span></h1>
      <p className="intro">Sign up as a patient to book appointments, pay and see your invoices.</p>

      {done ? (
        <section className="panel summary">
          <h2>Welcome, {done.user.name}</h2>
          <p className="muted">Your account is ready and you are logged in (patient #{done.user.id}).</p>
          <div className="row">
            <Link href="/book"><button>Book an appointment →</button></Link>
            <Link href="/appointments"><button className="secondary">My appointments</button></Link>
          </div>
        </section>
      ) : (
        <section className="panel" style={{ maxWidth: 460 }}>
          <form onSubmit={submit}>
            <label>Full name
              <input required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={e => setName(e.target.value)} />
            </label>
            <label>E-mail
              <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
            </label>
            <label>Password (at least 8 characters)
              <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
            </label>
            <label>Repeat the password
              <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} />
            </label>
            <button disabled={loading}>{loading ? 'Creating…' : 'Sign up'}</button>
          </form>
          <p className="muted">Already have an account? <Link href="/login">Log in</Link></p>
        </section>
      )}

      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
