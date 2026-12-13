'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authApi } from '../lib/api';

// Small client island inside the SSR page: cancels, then asks the server to re-render the page.
export function CancelButton({ id }: { id: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function cancel() {
    if (!window.confirm(`Cancel appointment #${id}?`)) return;
    setBusy(true); setError('');
    try {
      await authApi(`/appointments/${id}/cancel`, { method: 'PATCH', body: JSON.stringify({ reason: 'Cancelled by patient' }) });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="danger" disabled={busy} onClick={cancel}>{busy ? 'Cancelling…' : 'Cancel'}</button>
      {error && <small className="error-inline">{error}</small>}
    </>
  );
}
