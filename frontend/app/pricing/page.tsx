import Link from 'next/link';
import { api } from '../../lib/api';
import type { MedicalService } from '../../lib/types';

// ISR: built as static HTML, then regenerated in the background at most every 60 seconds.
// Why: prices change sometimes (the admin edits a service in M1) but not every second,
// so the page loads fast like a static page AND shows a new price within a minute without a redeploy.
// Integration: the prices come from M1's medical-services-service, through the API Gateway.
export const revalidate = 60;

export const metadata = { title: 'Pricing · CS425 Clinic' };

async function getServices(): Promise<MedicalService[]> {
  try {
    return await api<MedicalService[]>('/medical-services', { next: { revalidate: 60 } });
  } catch {
    return []; // gateway unreachable during build -> page still builds, filled at the next revalidation
  }
}

export default async function PricingPage() {
  const services = await getServices();
  const generatedAt = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' });
  const sorted = [...services].sort((a, b) => a.category.localeCompare(b.category) || a.price - b.price);

  return (
    <>
      <div className="eyebrow">PAYMENTS · PRICES FROM MEDICAL-SERVICES <span className="render-tag">ISR · 60s</span></div>
      <h1>Pricing</h1>
      <p className="intro">
        All prices in EGP, paid online at checkout. Last regenerated at {generatedAt}.
        See the <Link href="/refund-policy" className="accent">refund policy</Link>.
      </p>
      {!services.length && <p className="error">No prices found. Is the gateway running?</p>}

      {!!services.length && (
        <section className="panel">
          <table className="table">
            <thead><tr><th>Service</th><th>Category</th><th>Duration</th><th>Price</th></tr></thead>
            <tbody>
              {sorted.map(s => (
                <tr key={s.id}>
                  <td><b>{s.name}</b></td>
                  <td>{s.category}</td>
                  <td>{s.durationMinutes} min</td>
                  <td className="price">{s.price.toLocaleString()} EGP</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <p className="muted">Ready to book? <Link href="/book" className="accent">Book an appointment →</Link></p>
    </>
  );
}
