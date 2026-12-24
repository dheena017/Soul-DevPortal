import { API_BASE } from './api';

/** Calls the portal backend. Every failure becomes an Error whose message can be shown as it is. */
export async function request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      signal,
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new Error('The portal backend is not running.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      typeof data?.detail === 'string' ? data.detail
        : res.status === 422 ? 'Please check what you typed.'
          : res.status >= 500 ? 'The portal backend is not running or had a problem.'
            : `The portal backend answered ${res.status}.`
    );
  }
  return data as T;
}

/** "?a=1&b=2" without the empty values. */
export function query(values: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== '' && value !== undefined && value !== false && value !== 0) params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}
