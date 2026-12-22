import Link from 'next/link';
import { AuthLinks } from '../components/AuthLinks';
import './globals.css';

export const metadata = {
  title: 'CS425 Clinic',
  description: 'Clinic booking system: NestJS microservices, an API Gateway and Next.js',
};

// Shared shell (owned by M1). Teammates add their links to the nav.
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
        <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <header className="topbar">
          <Link href="/" className="brand">CS425 Clinic <span>SOC</span></Link>
          <nav>
            <Link href="/services">Services</Link>
            <Link href="/doctors">Doctors</Link>
            <Link href="/doctors/live">Live status</Link>
            <Link href="/admin/catalog">Admin</Link>
            <Link href="/book">Book</Link>
            <Link href="/appointments">My appointments</Link>
            <Link href="/quiz">Health quiz</Link>
            <Link href="/support">Support</Link>
            <Link href="/faq">FAQ</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/invoices">Invoices</Link>
            <Link href="/pharmacy">Pharmacy</Link>
            <Link href="/orders">My orders</Link>
            <Link href="/pharmacy/about">About pharmacy</Link>
            <AuthLinks />
            {/* M4: add your pages here */}
          </nav>
        </header>
        <main className="container">{children}</main>
        <footer>Next.js → API Gateway → NestJS microservices (each with its own MongoDB database)</footer>
      </body>
    </html>
  );
}
