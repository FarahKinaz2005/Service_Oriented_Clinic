import Link from 'next/link';
import { cookies } from 'next/headers';
import { api } from '../../lib/api';

// SSR: private data, fetched on every request.
export const dynamic = 'force-dynamic';

export default async function Orders() {
  const token = (await cookies()).get('token')?.value;
  const orders = token
    ? await api<{ id: number; productName: string; total: number; status: string }[]>('/orders', { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } }).catch(() => [])
    : [];
  return (<><h1>My orders</h1>
    {!token && <p className="error">Please log in first.</p>}
    {orders.map(o => (<section className="panel" key={o.id}>#{o.id} · {o.productName} · {o.total} EGP · {o.status} · <Link href={`/orders/${o.id}/track`} className="accent">Track</Link></section>))}</>);
}
