// M2 (Booking) types and helpers.
export const SLOTS_WS_URL = (process.env.NEXT_PUBLIC_SLOTS_WS_URL ?? 'http://localhost:4202').replace(/\/$/, '');

export type SlotStatus = 'free' | 'locked' | 'booked';

export type Slot = {
  id: string;
  doctorId: number;
  date: string;
  start: string;
  end: string;
  startsAt: string;
  status: SlotStatus;
  lockedBy: number | null;
  lockExpiresAt: string | null;
  appointmentId: number | null;
};

export type ScheduleDay = { date: string; day: string; working: boolean; total: number; free: number; booked: number };
export type Schedule = {
  doctorId: number;
  doctorName: string;
  workingHours: { start: string; end: string };
  slotMinutes: number;
  days: ScheduleDay[];
};

export type AppointmentStatus = 'pending_payment' | 'confirmed' | 'cancelled';

export type Appointment = {
  id: number;
  patientId: number;
  patientName: string;
  doctorId: number;
  doctorName: string;
  specialty: string;
  serviceId: number;
  serviceName: string;
  price: number;
  durationMinutes: number;
  slotId: string;
  date: string;
  start: string;
  end: string;
  startsAt: string;
  notes: string;
  status: AppointmentStatus;
  paymentStatus: 'unpaid' | 'paid' | 'refunded';
  paymentId: string | null;
  createdAt: string;
};

export type TokenPayload = { sub: number; name?: string; role: 'patient' | 'doctor' | 'admin'; doctorId?: number; exp?: number };

// Reads the JWT payload WITHOUT verifying it (only to know who is logged in on the page;
// the services always verify the signature).
export function decodeToken(token: string | null | undefined): TokenPayload | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = typeof atob === 'function' ? atob(part) : Buffer.from(part, 'base64').toString('utf8');
    return JSON.parse(json) as TokenPayload;
  } catch {
    return null;
  }
}

// The token is kept in localStorage (for client fetches and the WebSocket) AND in a cookie,
// because the SSR page /appointments runs on the server and can only read cookies.
export function saveToken(token: string) {
  const t = token.trim();
  localStorage.setItem('token', t);
  document.cookie = t
    ? `token=${encodeURIComponent(t)}; path=/; max-age=${60 * 60 * 24}; SameSite=Lax`
    : 'token=; path=/; max-age=0';
  window.dispatchEvent(new Event('token-changed')); // lets the nav (AuthLinks) update at once
}

export function readToken() {
  return typeof window === 'undefined' ? null : localStorage.getItem('token');
}

// Next 14 dates (YYYY-MM-DD) in Cairo time.
export function nextDates(days = 14) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  const first = new Date(`${today}T00:00:00Z`).getTime();
  return Array.from({ length: days }, (_, i) => new Date(first + i * 86_400_000).toISOString().slice(0, 10));
}

export function weekDay(date: string) {
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(`${date}T00:00:00Z`).getUTCDay()];
}

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  pending_payment: 'Waiting for payment',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
};
