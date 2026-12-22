'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authApi } from '../lib/api';

export function OrderButton({ productId }: { productId: number }) {
  const router = useRouter();
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  async function order() {
    try {
      const o = await authApi<{ id: number }>('/orders', { method: 'POST', body: JSON.stringify({ productId, quantity: 1, address }) });
      router.push(`/orders/${o.id}/track`);
    } catch (e) { setError((e as Error).message); }
  }
  return (<div className="row"><input value={address} onChange={e => setAddress(e.target.value)} placeholder="Delivery address" />
    <button onClick={order}>Order</button>{error && <span className="error">{error}</span>}</div>);
}
