import type { DoctorStatus } from '../lib/types';

const LABELS: Record<DoctorStatus, string> = { available: 'Available now', busy: 'With a patient', offline: 'Offline' };

export function StatusBadge({ status }: { status: DoctorStatus }) {
  return (
    <span className={`badge ${status}`}>
      <span className={`dot st-${status}`} />
      {LABELS[status]}
    </span>
  );
}
