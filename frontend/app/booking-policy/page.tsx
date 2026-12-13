import Link from 'next/link';

// SSG: rendered ONCE at build time, served as a static HTML file.
// Why: the policy is the same for everyone and changes only when the clinic edits it (then we redeploy).
// No data from any service is needed, so there is no reason to render it again.
export const dynamic = 'force-static';

export const metadata = { title: 'Booking policy · CS425 Clinic' };

export default function BookingPolicyPage() {
  const builtAt = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo' });
  return (
    <article className="policy">
      <div className="eyebrow">BOOKING <span className="render-tag">SSG</span></div>
      <h1>Booking policy</h1>
      <p className="intro">How booking, holding a slot, paying and cancelling work. Built at {builtAt}.</p>

      <h2>Choosing a slot</h2>
      <ul>
        <li>Appointments are booked in 30-minute slots inside the doctor&apos;s working days and hours.</li>
        <li>When you select a slot it is <b>held for you for 2 minutes</b>. Other patients see it as &quot;being booked&quot; and cannot take it.</li>
        <li>If you close the page, pick another slot, or the 2 minutes pass, the slot is released for everyone.</li>
        <li>You can hold one slot at a time.</li>
      </ul>

      <h2>Payment and confirmation</h2>
      <ul>
        <li>After you confirm, the appointment is <b>waiting for payment</b>. The slot stays reserved for you.</li>
        <li>It becomes <b>confirmed</b> as soon as the payment succeeds. You get a notification and a receipt.</li>
        <li>The price is fixed when you book, even if the clinic later changes it.</li>
      </ul>

      <h2>Cancelling</h2>
      <ul>
        <li>You can cancel any upcoming appointment from <Link href="/appointments" className="accent">My appointments</Link>.</li>
        <li>The slot is released immediately for other patients.</li>
        <li>If you had already paid, the refund is handled according to the <Link href="/refund-policy" className="accent">refund policy</Link>.</li>
        <li>Past appointments cannot be cancelled.</li>
      </ul>

      <p className="note"><Link href="/book" className="accent">Book an appointment →</Link></p>
    </article>
  );
}
