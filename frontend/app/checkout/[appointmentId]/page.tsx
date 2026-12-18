'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { TokenBox } from '../../../components/TokenBox';
import { authApi } from '../../../lib/api';
import { readToken } from '../../../lib/booking';
import { PAYMENT_BADGE, PAYMENT_LABEL, type Payment, TEST_CARDS, type WebhookEvent } from '../../../lib/payments';

// CSR: rendered in the browser only ('use client').
// Why: it is private (needs the patient's token from localStorage), interactive (card form, live result),
// and must never be cached or pre-built, because every appointment and every payment attempt is different.
export default function CheckoutPage() {
  const { appointmentId } = useParams<{ appointmentId: string }>();
  const [token, setToken] = useState<string | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [events, setEvents] = useState<WebhookEvent[]>([]);
  const [card, setCard] = useState({ cardHolder: '', cardNumber: TEST_CARDS.success, expiry: '12/30', cvc: '123' });
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => setToken(readToken()), []);

  // Step 1: ask payments-service for the payment (it reads the price from M2's appointments-service).
  useEffect(() => {
    if (!token) { setLoading(false); return; }
    setLoading(true); setError('');
    authApi<Payment>('/payments/checkout', { method: 'POST', body: JSON.stringify({ appointmentId: Number(appointmentId) }) })
      .then(p => { setPayment(p); setCard(c => ({ ...c, cardHolder: c.cardHolder || p.patientName })); })
      .catch(err => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, [token, appointmentId]);

  // Step 2: send the card. The provider answers through the WEBHOOK, then we show the result and the events received.
  async function pay(e: FormEvent) {
    e.preventDefault();
    if (!payment) return;
    setPaying(true); setError('');
    try {
      const p = await authApi<Payment>(`/payments/${payment.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ ...card, cardNumber: card.cardNumber.replace(/\s/g, '') }),
      });
      setPayment(p);
      setEvents(await authApi<WebhookEvent[]>(`/payments/${p.id}/events`));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPaying(false);
    }
  }

  const done = payment && (payment.status === 'paid' || payment.status === 'refunded');

  return (
    <>
      <div className="eyebrow">PAYMENTS-SERVICE <span className="render-tag">CSR</span></div>
      <h1>Checkout</h1>
      <p className="intro">Appointment #{appointmentId}. The price comes from the booking service; the result comes back through the payment provider&apos;s webhook.</p>

      <TokenBox onChange={t => setToken(t || null)} />
      {!token && <p className="error">Save a patient token above (node scripts/make-dev-token.mjs patient 5).</p>}
      {loading && <p className="muted">Loading the appointment…</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {payment && (
        <div className="two-column">
          <section className="panel">
            <h2>Summary</h2>
            <ul className="items">
              <li><span>Service</span><strong>{payment.serviceName}</strong></li>
              <li><span>Doctor</span><strong>{payment.doctorName}</strong></li>
              <li><span>When</span><strong>{payment.appointmentDate} {payment.appointmentStart}</strong></li>
              <li><span>Payment</span><strong>{payment.paymentId} · <span className={`badge ${PAYMENT_BADGE[payment.status]}`}>{PAYMENT_LABEL[payment.status]}</span></strong></li>
              <li><span>Total</span><strong className="price">{payment.amount.toLocaleString()} EGP</strong></li>
            </ul>
          </section>

          <section className="panel">
            {payment.status === 'paid' && (
              <div className="summary">
                <h2>Payment successful ✓</h2>
                <p>Card ending in {payment.cardLast4}. Your appointment is now <b>confirmed</b>.</p>
                <p>Invoice: <b>{payment.invoiceNumber ?? 'being created…'}</b></p>
                <div className="row">
                  <Link href="/invoices"><button>My invoices</button></Link>
                  <Link href="/appointments"><button className="secondary">My appointments</button></Link>
                </div>
              </div>
            )}

            {payment.status === 'refunded' && (
              <div className="summary">
                <h2>Payment refunded</h2>
                <p>{payment.refundReason}</p>
                <Link href="/appointments"><button className="secondary">My appointments</button></Link>
              </div>
            )}

            {!done && (
              <form onSubmit={pay}>
                <h2>Card details</h2>
                {payment.status === 'failed' && <p className="error">Last attempt failed: {payment.failureReason}. Try again.</p>}
                {payment.status === 'pending' && payment.attempts > 0 && (
                  <p className="error">The payment could not be confirmed yet (the booking service did not answer). Nothing was saved, please try again.</p>
                )}
                <label>Name on card
                  <input value={card.cardHolder} onChange={e => setCard({ ...card, cardHolder: e.target.value })} required />
                </label>
                <label>Card number
                  <input value={card.cardNumber} onChange={e => setCard({ ...card, cardNumber: e.target.value })} inputMode="numeric" required />
                </label>
                <div className="row">
                  <label style={{ flex: 1 }}>Expiry (MM/YY)
                    <input value={card.expiry} onChange={e => setCard({ ...card, expiry: e.target.value })} required />
                  </label>
                  <label style={{ flex: 1 }}>CVC
                    <input value={card.cvc} onChange={e => setCard({ ...card, cvc: e.target.value })} required />
                  </label>
                </div>
                <div className="row">
                  <button className="secondary" type="button" onClick={() => setCard({ ...card, cardNumber: TEST_CARDS.success })}>Test card: success</button>
                  <button className="secondary" type="button" onClick={() => setCard({ ...card, cardNumber: TEST_CARDS.declined })}>Test card: declined</button>
                </div>
                <button type="submit" disabled={paying}>{paying ? 'Waiting for the provider…' : `Pay ${payment.amount.toLocaleString()} EGP`}</button>
                <p className="muted">Test mode: no real money. The card number is never stored, only its last 4 digits.</p>
              </form>
            )}

            {!!events.length && (
              <>
                <h2 className="category-title">Webhook events received</h2>
                <ul className="items">
                  {events.map(ev => (
                    <li key={ev.eventId}>
                      <span><strong>{ev.type}</strong><small>{ev.eventId}</small></span>
                      <small>{new Date(ev.receivedAt).toLocaleTimeString('en-GB')} · {ev.result}</small>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
