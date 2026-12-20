export type UserRole = 'patient' | 'doctor' | 'admin';

// Stored in auth_db.users. The password is NEVER stored, only its bcrypt hash.
export type UserDoc = {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  doctorId?: number;
  createdAt: string;
};

// What the API returns (no hash).
export type PublicUser = Omit<UserDoc, 'passwordHash'>;
