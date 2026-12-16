// Reads the role and name from the JWT saved in localStorage (client components only).
// This only DECODES the token to choose what to show. The services still VERIFY it on every request.
export type TokenUser = { sub: number; role: 'patient' | 'doctor' | 'admin'; name?: string };

export function readTokenUser(): TokenUser | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem('token');
  if (!token) return null;
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const data = JSON.parse(atob(payload)) as TokenUser & { exp?: number };
    if (data.exp && data.exp * 1000 < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}
