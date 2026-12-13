'use client';
import { useEffect, useState } from 'react';
import { decodeToken, saveToken } from '../lib/booking';

// Until the team's Auth Service is ready: paste a token from `node scripts/make-dev-token.mjs patient 5`.
export function TokenBox({ onChange }: { onChange?: (token: string) => void }) {
  const [token, setToken] = useState('');
  const [saved, setSaved] = useState('');

  useEffect(() => {
    const t = localStorage.getItem('token') ?? '';
    setToken(t);
    setSaved(t);
  }, []);

  const who = decodeToken(saved);

  return (
    <div className="row token-box">
      <input value={token} onChange={e => setToken(e.target.value)} placeholder="Paste a JWT (patient / admin / doctor)" />
      <button className="secondary" onClick={() => { saveToken(token); setSaved(token.trim()); onChange?.(token.trim()); }}>
        Save token
      </button>
      <span className="status">{who ? `Logged in as ${who.name ?? 'user'} · ${who.role} #${who.sub}` : 'Not logged in'}</span>
    </div>
  );
}
