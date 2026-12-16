import type { TicketStatus } from '../lib/m5-types';

// open -> waiting for the clinic, answered -> clinic replied, closed.
const LABEL: Record<TicketStatus, string> = { open: 'Waiting for reply', answered: 'Answered', closed: 'Closed' };
const CLASS: Record<TicketStatus, string> = { open: 'busy', answered: 'available', closed: 'offline' };

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return <span className={`badge ${CLASS[status]}`}>{LABEL[status]}</span>;
}
