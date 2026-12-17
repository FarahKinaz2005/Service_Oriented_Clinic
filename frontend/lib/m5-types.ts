// M5 (Support & Quiz) types. Kept in their own file so they do not clash with teammates' edits.
export type TicketStatus = 'open' | 'answered' | 'closed';

export type TicketMessage = { id: number; from: 'patient' | 'admin'; authorName: string; text: string; createdAt: string };

export type Ticket = {
  id: number;
  patientId: number;
  patientName: string;
  subject: string;
  category: string;
  status: TicketStatus;
  messages: TicketMessage[];
  lastMessageId: number;
  lastMessageAt: string;
  createdAt: string;
};
export type TicketSummary = Omit<Ticket, 'messages'>;

export type WaitResponse = { changed: boolean; serverTime: string; status: TicketStatus; messages: TicketMessage[] };

export type FaqItem = { id: number; category: string; question: string; answer: string; order: number };

export type QuizOption = { label: string; category: string; points: number };
export type Question = { id: number; text: string; order: number; options: QuizOption[]; active: boolean };

export type QuizResult = {
  id: string;
  answers: { questionId: number; question: string; answer: string }[];
  scores: Record<string, number>;
  topCategory: string;
  recommendedServices: { id: number; name: string; category: string; price: number; durationMinutes: number }[];
  recommendedDoctors: { id: number; name: string; specialty: string; status: string }[];
  catalogReachable: boolean;
  createdAt: string;
};
