'use client';
import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { AuthResponse } from '../../lib/auth';
import { decodeToken, readToken, saveToken } from '../../lib/booking';

// CSR: the form, the token and the result live in the browser ('use client').
// The password goes to the gateway -> auth-service, which answers with a JWT. We keep it with saveToken(),
// and every other page (book, appointments, checkout, invoices...) already reads it from there.
export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [who, setWho] = useState<{ name?: string; role: string } | null>(null);

  useEffect(() => setWho(decodeToken(readToken())), []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const res = await api<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }), cache: 'no-store' });
      saveToken(res.token);
      setWho({ name: res.user.name, role: res.user.role });
      setPassword('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="eyebrow">AUTH SERVICE <span className="render-tag">CSR</span></div>
      <h1>Log <span className="accent">in</span></h1>
      <p className="intro">Use your e-mail and password. Your session works on every page of the clinic.</p>

      {who ? (
        <section className="panel summary">
          <h2>Logged in as {who.name ?? 'user'} ({who.role})</h2>
          <div className="row">
            <Link href="/book"><button>Book an appointment →</button></Link>
            <Link href="/appointments"><button className="secondary">My appointments</button></Link>
            <button className="secondary" onClick={() => { saveToken(''); setWho(null); }}>Logout</button>
          </div>
        </section>
      ) : (
        <section className="panel" style={{ maxWidth: 460 }}>
          <form onSubmit={submit}>
            <label>E-mail
              <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
            </label>
            <label>Password
              <input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
            </label>
            <button disabled={loading}>{loading ? 'Logging in…' : 'Log in'}</button>
          </form>
          <p className="muted">No account yet? <Link href="/signup">Sign up</Link></p>
        </section>
      )}

      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
