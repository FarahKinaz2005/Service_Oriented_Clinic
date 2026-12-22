export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type Payment = {
  id: number;
  paymentId: string;          // "pay_<id>": the reference sent to M2 and to invoices-service
  appointmentId: number;      // M2 appointment
  patientId: number;
  patientName: string;
  doctorName: string;
  serviceName: string;
  appointmentDate: string;
  appointmentStart: string;
  amount: number;             // EGP, copied from the appointment price (M2)
  currency: 'EGP';
  status: PaymentStatus;
  attempts: number;
  cardLast4: string | null;   // the full card number is never stored
  failureReason: string | null;
  refundReason: string | null;
  invoiceId: number | null;
  invoiceNumber: string | null;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  refundedAt: string | null;
  processingUntil?: string | null; // short lock while a pay request is running
};

// What the payment provider sends to POST /webhooks/provider.
export type ProviderEventType = 'payment.succeeded' | 'payment.failed';

// What M2 returns for GET /appointments/:id (only the fields we use).
export type Appointment = {
  id: number;
  patientId: number;
  patientName: string;
  doctorName: string;
  serviceName: string;
  price: number;
  date: string;
  start: string;
  status: 'pending_payment' | 'confirmed' | 'cancelled';
  paymentStatus: 'unpaid' | 'paid' | 'refunded';
};
