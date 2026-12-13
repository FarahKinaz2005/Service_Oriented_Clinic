import Link from 'next/link';
import { cookies } from 'next/headers';
import { CancelButton } from '../../components/CancelButton';
import { TokenBox } from '../../components/TokenBox';
import { api } from '../../lib/api';
import { type Appointment, decodeToken, STATUS_LABEL } from '../../lib/booking';

// SSR: rendered on the server on EVERY request, with the user's token read from the cookie.
// Why: the list is private (different for every user) and must always be current
// (a payment can confirm an appointment at any moment), so it cannot be cached or pre-built.
export const dynamic = 'force-dynamic';

export default async function AppointmentsPage() {
  const token = (await cookies()).get('token')?.value;
  const user = decodeToken(token);
  const renderedAt = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' });

  let appointments: Appointment[] = [];
  let error = '';
  if (token) {
    try {
      appointments = await api<Appointment[]>('/appointments', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch (err) {
      error = (err as Error).message;
    }
  }

  const title = user?.role === 'admin' ? 'All appointments' : user?.role === 'doctor' ? 'My patients' : 'My appointments';
  const upcoming = appointments.filter(a => a.status !== 'cancelled' && Date.parse(a.startsAt) > Date.now()).length;

  return (
    <>
      <div className="eyebrow">APPOINTMENTS-SERVICE <span className="render-tag">SSR</span></div>
      <h1>{title}</h1>
      <p className="intro">
        {user ? `${user.name ?? 'User'} (${user.role}) · ${upcoming} upcoming · ` : ''}rendered on the server at {renderedAt}.
      </p>

      <TokenBox />
      {!token && <p className="error">Save a token above, then reload the page.</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {token && !error && (
        <section className="panel">
          {!appointments.length ? (
            <p className="muted">No appointments yet. <Link href="/book" className="accent">Book one →</Link></p>
          ) : (
            <table className="table">
              <thead>
                <tr><th>#</th><th>When</th><th>Doctor</th><th>Service</th>{user?.role !== 'patient' && <th>Patient</th>}<th>Price</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {appointments.map(a => {
                  const future = Date.parse(a.startsAt) > Date.now();
                  return (
                    <tr key={a.id}>
                      <td>{a.id}</td>
                      <td>{a.date} {a.start}</td>
                      <td>{a.doctorName}</td>
                      <td>{a.serviceName}</td>
                      {user?.role !== 'patient' && <td>{a.patientName}</td>}
                      <td className="price">{a.price.toLocaleString()} EGP</td>
                      <td><span className={`badge ${a.status}`}>{STATUS_LABEL[a.status]}</span></td>
                      <td className="actions">
                        {a.status === 'pending_payment' && user?.role === 'patient' && <Link href={`/checkout/${a.id}`}><button>Pay</button></Link>}
                        {a.status !== 'cancelled' && future && user?.role !== 'doctor' && <CancelButton id={a.id} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}
    </>
  );
}
