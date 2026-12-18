import { HttpException, ServiceUnavailableException } from '@nestjs/common';

// Small helper for service-to-service calls (same as M2's): timeout, clear 503 when the other
// service is down, and the other service's own status code (400/404/409 ...) passed through.
export async function callService<T>(
  name: string, url: string, init: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(init.timeoutMs ?? 10000),
    });
  } catch (err) {
    console.error(`[payments-service] ${name} unreachable (${url}):`, (err as Error).message);
    throw new ServiceUnavailableException(`${name} is unavailable`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (body as { message?: string | string[] }).message ?? `${name} returned ${res.status}`;
    throw new HttpException({ statusCode: res.status, message, from: name }, res.status);
  }
  return body as T;
}

export function baseUrl(value: string | undefined, envName: string) {
  if (!value) throw new ServiceUnavailableException(`${envName} is not set`);
  return value.trim().replace(/\/$/, '');
}
