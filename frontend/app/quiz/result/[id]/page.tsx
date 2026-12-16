import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StatusBadge } from '../../../../components/StatusBadge';
import { api } from '../../../../lib/api';
import type { DoctorStatus } from '../../../../lib/types';
import type { QuizResult } from '../../../../lib/m5-types';

// SSR: rendered on the server on EVERY request.
// Why: each result is personal and only exists after someone submits the quiz, so it cannot be
// built ahead of time. Rendering on the server sends a finished page (no loading spinner), and the
// shareable link works when opened later.
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function QuizResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  let result: QuizResult;
  try {
    result = await api<QuizResult>(`/quiz/results/${id}`, { cache: 'no-store' });
  } catch {
    notFound();
  }

  const max = Math.max(1, ...Object.values(result.scores));
  const renderedAt = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' });

  return (
    <>
      <div className="eyebrow">HEALTH-QUIZ-SERVICE + M1 CATALOG <span className="render-tag">SSR</span></div>
      <h1>{result.topCategory === 'General' ? <>A routine <span className="accent">check-up</span></> : <>We suggest <span className="accent">{result.topCategory}</span></>}</h1>
      <p className="intro">Taken {new Date(result.createdAt).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })} · rendered at {renderedAt}. This is a suggestion, not a diagnosis.</p>

      <div className="two-column">
        <section className="panel">
          <h2>Your scores</h2>
          {Object.entries(result.scores).filter(([c]) => c !== 'General').map(([category, score]) => (
            <div key={category} className="score">
              <div className="row"><b>{category}</b><span className="muted" style={{ marginTop: 0 }}>{score}</span></div>
              <div className="bar"><span style={{ width: `${(score / max) * 100}%` }} /></div>
            </div>
          ))}
          <h2 style={{ marginTop: 28 }}>Your answers</h2>
          <ul className="items">
            {result.answers.map(a => (
              <li key={a.questionId}><div><strong>{a.question}</strong><small>{a.answer}</small></div></li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <h2>Recommended services</h2>
          {!result.catalogReachable && <p className="error">The catalog was unavailable when you submitted, so we could not load recommendations.</p>}
          {result.recommendedServices.length ? (
            <ul className="items">
              {result.recommendedServices.map(s => (
                <li key={s.id}>
                  <div><strong>{s.name}</strong><small>{s.category} · {s.durationMinutes} min</small></div>
                  <span className="price">{s.price.toLocaleString()} EGP</span>
                </li>
              ))}
            </ul>
          ) : result.catalogReachable && <p className="muted">No specific service stands out. Browse <Link href="/services" className="accent">all services</Link>.</p>}

          <h2 style={{ marginTop: 28 }}>Doctors for this</h2>
          {result.recommendedDoctors.length ? (
            <ul className="items">
              {result.recommendedDoctors.map(d => (
                <li key={d.id}>
                  <div><Link href={`/doctors/${d.id}`}><strong>{d.name}</strong></Link><small>{d.specialty}</small></div>
                  <StatusBadge status={d.status as DoctorStatus} />
                </li>
              ))}
            </ul>
          ) : <p className="muted">See <Link href="/doctors" className="accent">all doctors</Link>.</p>}
        </section>
      </div>
      <p className="note"><Link href="/quiz">← Take the quiz again</Link></p>
    </>
  );
}
