import Link from 'next/link';
import { api } from '../../lib/api';
import type { FaqItem } from '../../lib/m5-types';

// SSG: rendered ONCE at build time (`next build`), served as a static file.
// Why: FAQ answers change very rarely and are the same for every visitor, so the page should
// load instantly with no server work. A new FAQ shows up after the next deploy.
export const dynamic = 'force-static';

async function getFaq(): Promise<FaqItem[]> {
  try {
    return await api<FaqItem[]>('/faq', { cache: 'force-cache' });
  } catch {
    return []; // gateway unreachable during build -> page still builds
  }
}

export default async function FaqPage() {
  const faq = await getFaq();
  const byCategory = faq.reduce<Record<string, FaqItem[]>>((acc, f) => {
    (acc[f.category] ??= []).push(f);
    return acc;
  }, {});
  const builtAt = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo' });

  return (
    <>
      <div className="eyebrow">SUPPORT-TICKETS-SERVICE <span className="render-tag">SSG</span></div>
      <h1>Frequently asked <span className="accent">questions</span></h1>
      <p className="intro">Page generated at build time: {builtAt}. Didn&apos;t find your answer? <Link href="/support" className="accent">Open a support ticket</Link>.</p>
      {!faq.length && <p className="error">No FAQ found. Was the gateway running during the build?</p>}
      {Object.entries(byCategory).map(([category, items]) => (
        <section key={category} className="panel" style={{ marginBottom: 16 }}>
          <h2 className="category-title" style={{ marginTop: 0 }}>{category}</h2>
          {items.map(f => (
            <details key={f.id} className="faq-item">
              <summary>{f.question}</summary>
              <p className="muted">{f.answer}</p>
            </details>
          ))}
        </section>
      ))}
    </>
  );
}
