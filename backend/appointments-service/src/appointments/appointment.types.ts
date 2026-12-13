export const APPOINTMENT_STATUSES = ['pending_payment', 'confirmed', 'cancelled'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

// Shape of one document in the "appointments" collection (appointments_db).
// Doctor and service names/prices are COPIED in at booking time (from M1), so this service
// can show an appointment even if M1 is down, and the price the patient agreed to never changes.
export type Appointment = {
  id: number;
  patientId: number;             // JWT sub
  patientName: string;
  doctorId: number;              // M1 doctors_db
  doctorName: string;
  specialty: string;
  serviceId: number;             // M1 medical_services_db
  serviceName: string;
  price: number;                 // EGP, used by M3 (payments)
  durationMinutes: number;
  slotId: string;                // slots_db
  date: string;                  // "YYYY-MM-DD"
  start: string;                 // "HH:mm"
  end: string;
  startsAt: string;              // ISO, used by M4 reminders
  notes: string;
  status: AppointmentStatus;
  paymentStatus: 'unpaid' | 'paid' | 'refunded';
  paymentId: string | null;      // from M3
  createdAt: string;
  updatedAt: string;
};

// The event sent to M4 (notifications-service): POST {NOTIFICATIONS_SERVICE_URL}/events
export type AppointmentEventType = 'appointment.booked' | 'appointment.confirmed' | 'appointment.cancelled';
