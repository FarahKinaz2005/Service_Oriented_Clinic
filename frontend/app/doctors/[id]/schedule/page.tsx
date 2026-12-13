import Link from 'next/link';
import { notFound } from 'next/navigation';
import { api } from '../../../../lib/api';
import type { Schedule } from '../../../../lib/booking';
import type { Doctor } from '../../../../lib/types';

// ISR: each doctor's weekly schedule is generated as static HTML and rebuilt in the background
// at most every 60 seconds.
// Why: it is public, many patients open it, and a 1-minute-old count of free slots is fine
// (the exact live state is on /book through the WebSocket).
export const revalidate = 60;

// Pre-build the existing doctors at `next build`; a new doctor's page is built on its first visit.
export async function generateStaticParams() {
  try {
    const doctors = await api<Doctor[]>('/doctors', { next: { revalidate: 60 } });
    return doctors.map(d => ({ id: String(d.id) }));
  } catch {
    return [];
  }
}

export default async function DoctorSchedulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  let schedule: Schedule;
  try {
    schedule = await api<Schedule>(`/slots/schedule/${id}?days=7`, { next: { revalidate: 60 } });
  } catch {
    notFound();
  }
  const generatedAt = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' });

  return (
    <>
      <div className="eyebrow">SCHEDULE-SLOTS-SERVICE <span className="render-tag">ISR · 60s</span></div>
      <h1>{schedule.doctorName}&apos;s week</h1>
      <p className="intro">
        {schedule.workingHours.start}–{schedule.workingHours.end} · {schedule.slotMinutes}-minute slots · last regenerated at {generatedAt}.
      </p>
      <section className="panel">
        <table className="table">
          <thead><tr><th>Day</th><th>Date</th><th>Free</th><th>Booked</th><th /></tr></thead>
          <tbody>
            {schedule.days.map(d => (
              <tr key={d.date}>
                <td>{d.day}</td>
                <td>{d.date}</td>
                {d.working ? (
                  <>
                    <td className="price">{d.free} / {d.total}</td>
                    <td>{d.booked}</td>
                    <td>{d.free > 0 && <Link href={`/book?doctorId=${schedule.doctorId}`}><button>Book</button></Link>}</td>
                  </>
                ) : <td colSpan={3} className="muted">Not working</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="note"><Link href={`/doctors/${schedule.doctorId}`}>← Doctor profile</Link></p>
    </>
  );
}
