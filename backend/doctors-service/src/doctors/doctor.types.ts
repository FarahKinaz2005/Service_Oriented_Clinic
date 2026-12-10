export const DOCTOR_STATUSES = ['available', 'busy', 'offline'] as const;
export type DoctorStatus = (typeof DOCTOR_STATUSES)[number];

export const WEEK_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;

// Shape of one document in the "doctors" collection (doctors_db).
export type Doctor = {
  id: number;
  name: string;
  specialty: string;
  experienceYears: number;
  bio: string;
  photoUrl: string;
  serviceIds: number[];          // IDs from medical-services-service
  availableDays: string[];
  workingHours: { start: string; end: string };
  status: DoctorStatus;          // what the short-polling board shows
  statusUpdatedAt: string;
  createdAt: string;
};
