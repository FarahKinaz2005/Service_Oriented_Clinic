import Link from 'next/link';

// SSG: rendered ONCE at build time, served as a static HTML file.
// Why: the refund policy is the same for everyone and changes only when the clinic edits it (then we redeploy).
// It needs no data from any service, so there is no reason to render it again.
export const dynamic = 'force-static';

export const metadata = { title: 'Refund policy · CS425 Clinic' };

export default function RefundPolicyPage() {
  const builtAt = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo' });
  return (
    <article className="policy">
      <div className="eyebrow">PAYMENTS <span className="render-tag">SSG</span></div>
      <h1>Refund policy</h1>
      <p className="intro">How payments, invoices and refunds work at the clinic. Built at {builtAt}.</p>

      <h2>Paying for an appointment</h2>
      <ul>
        <li>You pay online from <Link href="/appointments" className="accent">My appointments</Link> → <b>Pay</b>. Prices are in EGP and are fixed when you book.</li>
        <li>Your appointment is <b>confirmed</b> as soon as the payment provider tells us the payment succeeded.</li>
        <li>If the card is declined, nothing is charged and the appointment stays <b>waiting for payment</b>. You can try again.</li>
        <li>We never store your card number, only its last 4 digits for the invoice.</li>
      </ul>

      <h2>Invoices</h2>
      <ul>
        <li>An invoice (<b>INV-year-number</b>) is created automatically for every successful payment.</li>
        <li>You can see all your invoices on the <Link href="/invoices" className="accent">Invoices</Link> page.</li>
        <li>A refunded payment keeps its invoice, marked <b>Refunded</b>.</li>
      </ul>

      <h2>Refunds</h2>
      <ul>
        <li><b>Cancelled before the payment arrived:</b> the payment is refunded automatically, in full.</li>
        <li><b>Cancelled more than 24 hours before the appointment:</b> full refund.</li>
        <li><b>Cancelled less than 24 hours before:</b> please contact <Link href="/support" className="accent">Support</Link>; the clinic decides case by case.</li>
        <li><b>The clinic cancels</b> (for example the doctor is unavailable): full refund.</li>
        <li>Refunds go back to the same card. In test mode no real money moves.</li>
      </ul>

      <p className="muted">See also the <Link href="/booking-policy" className="accent">booking policy</Link> and our <Link href="/pricing" className="accent">prices</Link>.</p>
    </article>
  );
}
