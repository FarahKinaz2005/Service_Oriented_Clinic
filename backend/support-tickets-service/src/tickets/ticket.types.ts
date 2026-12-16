export const TICKET_STATUSES = ['open', 'answered', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_CATEGORIES = ['Booking', 'Payments', 'Pharmacy', 'Technical', 'Other'] as const;

export type TicketMessage = {
  id: number;                    // 1, 2, 3 ... inside one ticket
  from: 'patient' | 'admin';
  authorName: string;
  text: string;
  createdAt: string;
};

// Shape of one document in the "tickets" collection (support_db).
export type Ticket = {
  id: number;
  patientId: number;             // "sub" from the patient's JWT
  patientName: string;
  subject: string;
  category: string;
  status: TicketStatus;          // open = waiting for admin, answered = admin replied, closed
  messages: TicketMessage[];
  lastMessageId: number;         // what the long-polling wait endpoint compares against
  lastMessageAt: string;
  updatedAt: string;
  createdAt: string;
};
