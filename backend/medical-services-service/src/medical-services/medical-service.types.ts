// Shape of one document in the "services" collection (medical_services_db).
export type MedicalService = {
  id: number;
  name: string;
  category: string;
  price: number;            // EGP
  durationMinutes: number;
  description: string;
  imageUrl: string;
  active: boolean;
  createdAt: string;
};
