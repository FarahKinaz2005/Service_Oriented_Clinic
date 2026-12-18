export type InvoiceStatus = 'paid' | 'refunded';
export const INVOICE_STATUSES: InvoiceStatus[] = ['paid', 'refunded'];

export type Invoice = {
  id: number;
  number: string;          // e.g. INV-2026-0001
  paymentId: string;       // payments-service id, e.g. "pay_3"
  appointmentId: number;   // M2 appointment
  patientId: number;
  patientName: string;
  doctorName: string;
  serviceName: string;
  appointmentDate: string; // "2026-12-20"
  appointmentStart: string; // "10:00"
  amount: number;          // EGP
  currency: 'EGP';
  cardLast4: string;
  status: InvoiceStatus;
  issuedAt: string;
  refundedAt: string | null;
};
