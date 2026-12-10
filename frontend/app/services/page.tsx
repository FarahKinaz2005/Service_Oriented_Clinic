import { api } from '../../lib/api';
import type { MedicalService } from '../../lib/types';

// SSG: rendered ONCE at build time (`next build`). The HTML is a static file.
// Why: the treatment catalogue rarely changes, so it should load instantly and need no server work.
// To show a new service here you redeploy (or move this page to ISR).
export const dynamic = 'force-static';

async function getServices(): Promise<MedicalService[]> {
  try {
    return await api<MedicalService[]>('/medical-services', { cache: 'force-cache' });
  } catch {
    return []; // gateway unreachable during build -> page still builds
  }
}

export default async function ServicesPage() {
  const services = await getServices();
  const byCategory = services.reduce<Record<string, MedicalService[]>>((acc, s) => {
    (acc[s.category] ??= []).push(s);
    return acc;
  }, {});
  const builtAt = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo' });

  return (
    <>
      <div className="eyebrow">MEDICAL-SERVICES-SERVICE <span className="render-tag">SSG</span></div>
      <h1>Our services</h1>
      <p className="intro">Prices are in EGP. Page generated at build time: {builtAt}.</p>
      {!services.length && <p className="error">No services found. Was the gateway running during the build?</p>}
      {Object.entries(byCategory).map(([category, items]) => (
        <section key={category}>
          <h2 className="category-title">{category}</h2>
          <div className="grid-cards">
            {items.map(s => (
              <article key={s.id} className="card">
                <h3>{s.name}</h3>
                <p>{s.description || 'No description yet.'}</p>
                <div className="meta"><span className="price">{s.price.toLocaleString()} EGP</span> · {s.durationMinutes} min</div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
