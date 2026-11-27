import { apiBase, csrfHeaders, SESSION_EXPIRED } from './session';

export async function privateRequest(path: string, method = 'GET', body?: unknown): Promise<Response> {
  const signal = AbortSignal.timeout(path === 'auth/account/export' ? 40_000 : 15_000);
  const headers = method === 'GET' ? {} : await csrfHeaders(signal);
  const response = await fetch(`${apiBase}/api/v1/${path}`, {
    method, credentials: 'include', cache: 'no-store', signal,
    headers: body === undefined ? headers : { ...headers, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 401) window.dispatchEvent(new Event(SESSION_EXPIRED));
  return response;
}

export async function privateJson<T>(path: string, schema: { parse(value: unknown): T }, method = 'GET', body?: unknown): Promise<T> {
  const response = await privateRequest(path, method, body);
  if (!response.ok) {
    const errors: Record<number, string> = {
      400: 'Check the information and try again.',
      401: 'Your session has ended. Sign in again.',
      403: 'You do not have permission for this action.',
      404: 'This item is unavailable.',
      409: 'The item changed or expired. Refresh and try again.',
      413: 'The attachment is too large.',
      429: 'You have reached the request limit. Try again later.',
    };
    throw new Error(errors[response.status] ?? 'The service is temporarily unavailable.');
  }
  return schema.parse(response.status === 204 ? null : await response.json());
}
