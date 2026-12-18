// M3 (Payments) types and labels.
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type Payment = {
  id: number;
  paymentId: string;
  appointmentId: number;
  patientId: number;
  patientName: string;
  doctorName: string;
  serviceName: string;
  appointmentDate: string;
  appointmentStart: string;
  amount: number;
  currency: 'EGP';
  status: PaymentStatus;
  attempts: number;
  cardLast4: string | null;
  failureReason: string | null;
  refundReason: string | null;
  invoiceId: number | null;
  invoiceNumber: string | null;
  createdAt: string;
  paidAt: string | null;
  refundedAt: string | null;
};

export type WebhookEvent = { eventId: string; type: string; paymentId: string; amount: number; result: string; receivedAt: string };

export type Invoice = {
  id: number;
  number: string;
  paymentId: string;
  appointmentId: number;
  patientId: number;
  patientName: string;
  doctorName: string;
  serviceName: string;
  appointmentDate: string;
  appointmentStart: string;
  amount: number;
  currency: 'EGP';
  cardLast4: string;
  status: 'paid' | 'refunded';
  issuedAt: string;
  refundedAt: string | null;
};

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  pending: 'Waiting for the provider',
  paid: 'Paid',
  failed: 'Failed',
  refunded: 'Refunded',
};

// Badge colours: reuse the team's existing classes from globals.css (no new CSS).
export const PAYMENT_BADGE: Record<PaymentStatus, string> = {
  pending: 'pending_payment',
  paid: 'confirmed',
  failed: 'cancelled',
  refunded: 'cancelled',
};

// Test cards understood by the fake payment provider.
export const TEST_CARDS = { success: '4242424242424242', declined: '4000000000000002' };
