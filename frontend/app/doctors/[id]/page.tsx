import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StatusBadge } from '../../../components/StatusBadge';
import { api } from '../../../lib/api';
import type { Doctor, MedicalService } from '../../../lib/types';

// SSR: rendered on the server on EVERY request.
// Why: the profile shows the doctor's current status and the services they offer right now,
// so it must never be stale. It also needs no JavaScript in the browser to show the data.
export const dynamic = 'force-dynamic';

export default async function DoctorProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  let doctor: Doctor;
  try {
    doctor = await api<Doctor>(`/doctors/${id}`, { cache: 'no-store' });
  } catch {
    notFound();
  }

  // Integration inside M1: the doctor stores service IDs; names/prices come from medical-services-service.
  const services = (
    await Promise.all(
      doctor.serviceIds.map(sid =>
        api<MedicalService>(`/medical-services/${sid}`, { cache: 'no-store' }).catch(() => null),
      ),
    )
  ).filter((s): s is MedicalService => s !== null);

  const renderedAt = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' });

  return (
    <>
      <div className="eyebrow">DOCTORS-SERVICE + MEDICAL-SERVICES-SERVICE <span className="render-tag">SSR</span></div>
      <h1>{doctor.name}</h1>
      <p className="intro">{doctor.specialty} · {doctor.experienceYears} years · rendered at {renderedAt}</p>
      <div className="two-column">
        <section className="panel">
          <h2>About</h2>
          <p><StatusBadge status={doctor.status} /></p>
          <p className="muted">{doctor.bio || 'No bio yet.'}</p>
          <p><b>Days:</b> {doctor.availableDays.join(', ')}</p>
          <p><b>Hours:</b> {doctor.workingHours.start} – {doctor.workingHours.end}</p>
        </section>
        <section className="panel">
          <h2>Services offered</h2>
          {services.length ? (
            <ul className="items">
              {services.map(s => (
                <li key={s.id}>
                  <div><strong>{s.name}</strong><small>{s.category} · {s.durationMinutes} min</small></div>
                  <span className="row">
                    <span className="price">{s.price.toLocaleString()} EGP</span>
                    <Link href={`/book?doctorId=${doctor.id}&serviceId=${s.id}`}><button>Book</button></Link>
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="muted">No services linked.</p>}
          <p className="note"><Link href={`/doctors/${doctor.id}/schedule`} className="accent">This week&apos;s schedule →</Link></p>
        </section>
      </div>
      <p className="note"><Link href="/doctors">← All doctors</Link></p>
    </>
  );
}
