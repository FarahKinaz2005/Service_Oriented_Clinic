export const SLOT_STATUSES = ['free', 'locked', 'booked'] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];

// Same order as JavaScript's Date.getUTCDay(): 0 = Sunday.
export const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

// Shape of one document in the "slots" collection (slots_db).
export type Slot = {
  id: string;                    // "<doctorId>-<yyyymmdd>-<hhmm>", e.g. "1-20261215-1000"
  doctorId: number;              // doctor in M1's doctors_db
  date: string;                  // "YYYY-MM-DD"
  start: string;                 // "HH:mm"
  end: string;                   // "HH:mm"
  startsAt: string;              // ISO time (Cairo, +02:00)
  status: SlotStatus;
  lockedBy: number | null;       // patient id (JWT sub) holding the lock
  lockExpiresAt: string | null;  // ISO, the lock is released after this
  appointmentId: number | null;  // set when booked (appointments_db)
  updatedAt: string;
};

// What M1 returns for GET /doctors/:id (only the fields we use).
export type DoctorInfo = {
  id: number;
  name: string;
  availableDays: string[];
  workingHours: { start: string; end: string };
};
