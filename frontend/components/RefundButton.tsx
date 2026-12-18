'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authApi } from '../lib/api';

// Small client island inside the SSR /invoices page (admin only): refunds, then asks the server to re-render.
export function RefundButton({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function refund() {
    const reason = window.prompt(`Refund ${paymentId}? Reason:`, 'Refunded by the clinic');
    if (reason === null) return;
    setBusy(true); setError('');
    try {
      await authApi(`/payments/${paymentId.replace('pay_', '')}/refund`, { method: 'POST', body: JSON.stringify({ reason }) });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="danger" disabled={busy} onClick={refund}>{busy ? 'Refunding…' : 'Refund'}</button>
      {error && <small className="error-inline">{error}</small>}
    </>
  );
}
