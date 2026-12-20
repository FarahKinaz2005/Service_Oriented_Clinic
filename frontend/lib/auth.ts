// Auth (login / signup) types.
export type AuthUser = {
  id: number;
  name: string;
  email: string;
  role: 'patient' | 'doctor' | 'admin';
  doctorId?: number;
  createdAt: string;
};

export type AuthResponse = { token: string; user: AuthUser };
