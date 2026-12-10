export type DoctorStatus = 'available' | 'busy' | 'offline';

export type Doctor = {
  id: number;
  name: string;
  specialty: string;
  experienceYears: number;
  bio: string;
  photoUrl: string;
  serviceIds: number[];
  availableDays: string[];
  workingHours: { start: string; end: string };
  status: DoctorStatus;
  statusUpdatedAt: string;
};

export type StatusItem = Pick<Doctor, 'id' | 'name' | 'specialty' | 'status' | 'statusUpdatedAt'>;
export type StatusBoard = { serverTime: string; changed: number; items: StatusItem[] };

export type MedicalService = {
  id: number;
  name: string;
  category: string;
  price: number;
  durationMinutes: number;
  description: string;
  imageUrl: string;
  active: boolean;
};
