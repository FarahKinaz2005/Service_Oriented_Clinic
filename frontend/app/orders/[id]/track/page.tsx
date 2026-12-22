'use client';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { authApi } from '../../../../lib/api';
import { readTokenUser } from '../../../../lib/token';

const STEPS = ['pending_payment', 'preparing', 'out_for_delivery', 'delivered'];
const LABELS = ['Waiting for payment', 'Preparing', 'Out for delivery', 'Delivered'];

// CSR + WebSocket: live order status.
export default function Track() {
  const { id } = useParams<{ id: string }>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [role, setRole] = useState('');
  useEffect(() => setRole(readTokenUser()?.role ?? ''), []);
  const send = (path: string, method: string, body?: object) =>
    authApi(`/orders/${id}/${path}`, { method, body: body && JSON.stringify(body) }).catch(e => setError((e as Error).message));
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_ORDERS_WS_URL ?? 'http://localhost:4602';
    const socket = io(`${url}/orders`, { auth: { token: localStorage.getItem('token') } });
    socket.on('connect', () => socket.emit('join', { orderId: Number(id) }));
    socket.on('order:updated', o => setStatus(o.status));
    socket.on('order:error', setError);
    return () => { socket.disconnect(); };
  }, [id]);
  return (<><h1>Order #{id}</h1>{error && <p className="error">{error}</p>}
    <ol>{LABELS.map((label, i) => <li key={label} className={i <= STEPS.indexOf(status) ? '' : 'muted'}>{STEPS[i] === status ? <b>{label}</b> : label}</li>)}</ol>
    {role === 'patient' && status === 'pending_payment' && <button onClick={() => send('demo-pay', 'POST')}>Pay (demo)</button>}
    {role === 'admin' && status === 'preparing' && <button onClick={() => send('status', 'PATCH', { status: 'out_for_delivery' })}>Send out for delivery</button>}
    {role === 'admin' && status === 'out_for_delivery' && <button onClick={() => send('status', 'PATCH', { status: 'delivered' })}>Mark as delivered</button>}
    {role === 'patient' && <button className="secondary" onClick={() => authApi<{ id: number }>(`/orders/${id}/support`, { method: 'POST' })
      .then(ticket => { window.location.href = `/support/${ticket.id}`; }).catch(e => setError((e as Error).message))}>Report a problem</button>}
  </>);
}
