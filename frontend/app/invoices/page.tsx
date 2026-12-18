import Link from 'next/link';
import { cookies } from 'next/headers';
import { RefundButton } from '../../components/RefundButton';
import { TokenBox } from '../../components/TokenBox';
import { api } from '../../lib/api';
import { decodeToken } from '../../lib/booking';
import { type Invoice, PAYMENT_BADGE } from '../../lib/payments';

// SSR: rendered on the server on EVERY request, with the user's token read from the cookie.
// Why: invoices are private (different for every patient) and must be current
// (a payment webhook can add an invoice, or a refund can change one, at any moment), so no caching.
export const dynamic = 'force-dynamic';

export const metadata = { title: 'Invoices · CS425 Clinic' };

export default async function InvoicesPage() {
  const token = (await cookies()).get('token')?.value;
  const user = decodeToken(token);
  const renderedAt = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' });

  let invoices: Invoice[] = [];
  let error = '';
  if (token) {
    try {
      invoices = await api<Invoice[]>('/invoices', { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } });
    } catch (err) {
      error = (err as Error).message;
    }
  }

  const isAdmin = user?.role === 'admin';
  const total = invoices.filter(i => i.status === 'paid').reduce((sum, i) => sum + i.amount, 0);

  return (
    <>
      <div className="eyebrow">INVOICES-SERVICE <span className="render-tag">SSR</span></div>
      <h1>{isAdmin ? 'All invoices' : 'My invoices'}</h1>
      <p className="intro">
        {user ? `${user.name ?? 'User'} (${user.role}) · ${invoices.length} invoices · ${total.toLocaleString()} EGP paid · ` : ''}
        rendered on the server at {renderedAt}.
      </p>

      <TokenBox />
      {!token && <p className="error">Save a token above, then reload the page.</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {token && !error && (
        <section className="panel">
          {!invoices.length ? (
            <p className="muted">No invoices yet. Pay an appointment from <Link href="/appointments" className="accent">My appointments</Link>.</p>
          ) : (
            <table className="table">
              <thead>
                <tr><th>Invoice</th><th>Issued</th>{isAdmin && <th>Patient</th>}<th>Service</th><th>Appointment</th><th>Card</th><th>Amount</th><th>Status</th>{isAdmin && <th />}</tr>
              </thead>
              <tbody>
                {invoices.map(i => (
                  <tr key={i.id}>
                    <td><b>{i.number}</b><br /><small className="muted">{i.paymentId}</small></td>
                    <td>{new Date(i.issuedAt).toLocaleDateString('en-GB')}</td>
                    {isAdmin && <td>{i.patientName}</td>}
                    <td>{i.serviceName}<br /><small className="muted">{i.doctorName}</small></td>
                    <td>#{i.appointmentId} · {i.appointmentDate} {i.appointmentStart}</td>
                    <td>•••• {i.cardLast4}</td>
                    <td className="price">{i.amount.toLocaleString()} EGP</td>
                    <td><span className={`badge ${PAYMENT_BADGE[i.status]}`}>{i.status === 'paid' ? 'Paid' : 'Refunded'}</span></td>
                    {isAdmin && <td className="actions">{i.status === 'paid' && <RefundButton paymentId={i.paymentId} />}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </>
  );
}
