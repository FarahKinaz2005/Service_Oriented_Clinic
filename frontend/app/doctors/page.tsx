import Link from 'next/link';
import { api } from '../../lib/api';
import type { Doctor } from '../../lib/types';

// ISR: built as static HTML, then regenerated in the background at most every 60 seconds.
// Why: the doctors list changes sometimes (new doctor, new specialty) but not every second,
// so we get static speed AND fresh data without a redeploy.
export const revalidate = 60;

async function getDoctors(): Promise<Doctor[]> {
  try {
    return await api<Doctor[]>('/doctors', { next: { revalidate: 60 } });
  } catch {
    return [];
  }
}

export default async function DoctorsPage() {
  const doctors = await getDoctors();
  const generatedAt = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' });

  return (
    <>
      <div className="eyebrow">DOCTORS-SERVICE <span className="render-tag">ISR · 60s</span></div>
      <h1>Our doctors</h1>
      <p className="intro">Last regenerated at {generatedAt}. For live availability see <Link href="/doctors/live" className="accent">Live status</Link>.</p>
      {!doctors.length && <p className="error">No doctors found.</p>}
      <div className="grid-cards">
        {doctors.map(d => (
          <Link key={d.id} href={`/doctors/${d.id}`} className="card tile">
            <span>{d.specialty.toUpperCase()}</span>
            <h3>{d.name}</h3>
            <p>{d.experienceYears} years of experience</p>
            <div className="meta">{d.availableDays.join(' · ')} | {d.workingHours.start}–{d.workingHours.end}</div>
          </Link>
        ))}
      </div>
    </>
  );
}
