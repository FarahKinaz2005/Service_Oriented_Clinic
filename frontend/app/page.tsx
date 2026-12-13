import Link from 'next/link';

export default function Home() {
  return (
    <>
      <div className="eyebrow">CS425 · SERVICE-ORIENTED COMPUTING</div>
      <h1>Book the right doctor, <span className="accent">in minutes.</span></h1>
      <p className="intro">Browse our medical services, meet the doctors, and see who is available right now.</p>
      <div className="tiles">
        <Link href="/services" className="tile"><span>SSG</span><h2>Services</h2><p>All treatments with prices and duration.</p><b>Open →</b></Link>
        <Link href="/doctors" className="tile"><span>ISR</span><h2>Doctors</h2><p>Our doctors and their specialties.</p><b>Open →</b></Link>
        <Link href="/doctors/live" className="tile"><span>CSR · SHORT POLLING</span><h2>Live status</h2><p>Who is available right now.</p><b>Open →</b></Link>
        <Link href="/book" className="tile"><span>CSR · WEBSOCKET</span><h2>Book</h2><p>Pick a free slot; it is held for you live.</p><b>Open →</b></Link>
        <Link href="/appointments" className="tile"><span>SSR</span><h2>My appointments</h2><p>Your bookings and their status.</p><b>Open →</b></Link>
        <Link href="/booking-policy" className="tile"><span>SSG</span><h2>Booking policy</h2><p>Holding, paying and cancelling.</p><b>Open →</b></Link>
        <Link href="/admin/catalog" className="tile"><span>CSR</span><h2>Admin</h2><p>Manage doctors and services.</p><b>Open →</b></Link>
      </div>
    </>
  );
}
