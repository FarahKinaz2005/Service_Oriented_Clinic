'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { decodeToken, readToken, saveToken } from '../lib/booking';

// Nav item: "Login / Sign up" when logged out, "Name (role) · Logout" when logged in.
// It re-reads the token whenever saveToken() runs (event "token-changed") or another tab changes it.
export function AuthLinks() {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => setToken(readToken());
    sync();
    setReady(true);
    window.addEventListener('token-changed', sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('token-changed', sync); window.removeEventListener('storage', sync); };
  }, []);

  if (!ready) return null;
  const me = decodeToken(token);
  if (!me) return <><Link href="/login">Login</Link><Link href="/signup">Sign up</Link></>;
  return (
    <>
      <span className="status">{me.name ?? 'User'} ({me.role})</span>
      <a href="/login" onClick={e => { e.preventDefault(); saveToken(''); window.location.href = '/login'; }}>Logout</a>
    </>
  );
}
