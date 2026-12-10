// Every call goes to the API Gateway, never to a service directly.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

// Next.js fetch options decide the rendering method of server pages:
//   { cache: 'force-cache' }        -> SSG (fetched once at build time)
//   { next: { revalidate: 60 } }    -> ISR (rebuilt in the background every 60 s)
//   { cache: 'no-store' }           -> SSR (fetched on every request)
type NextFetchInit = RequestInit & { next?: { revalidate?: number | false; tags?: string[] } };

export async function api<T>(path: string, init: NextFetchInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    });
  } catch {
    throw new Error(`Cannot reach the API Gateway at ${API_URL}`);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = (data as { message?: string | string[] })?.message;
    throw new Error(Array.isArray(message) ? message.join(', ') : message || `Request failed (${response.status})`);
  }
  return data as T;
}

// Same as api() but adds the JWT saved after login (client components only).
export function authApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return api<T>(path, {
    ...init,
    cache: 'no-store',
    headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
}
