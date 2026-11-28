export class MobileApiError extends Error {
  readonly status: number;

  constructor(status: number) {
    super('Custerra request failed');
    this.status = status;
  }
}

export type SessionTokens = {
  accessToken: string;
  refreshToken: string;
  accessUntil: string;
  refreshUntil: string;
};

export function parseSession(value: unknown): SessionTokens {
  const row = value as Partial<SessionTokens> | undefined;
  if (!row || typeof row.accessToken !== 'string' || !/^cma_[A-Za-z0-9_-]{43}$/.test(row.accessToken)
    || typeof row.refreshToken !== 'string' || !/^cmr_[A-Za-z0-9_-]{43}$/.test(row.refreshToken)
    || typeof row.accessUntil !== 'string' || !Number.isFinite(Date.parse(row.accessUntil))
    || typeof row.refreshUntil !== 'string' || !Number.isFinite(Date.parse(row.refreshUntil))
    || Date.parse(row.accessUntil) > Date.parse(row.refreshUntil)) {
    throw new Error('Invalid device session');
  }
  return { accessToken: row.accessToken, refreshToken: row.refreshToken, accessUntil: row.accessUntil, refreshUntil: row.refreshUntil };
}

export async function endDeviceSession(clearStored: () => Promise<void>, revoke: () => Promise<void>) {
  const [storage, server] = await Promise.allSettled([Promise.resolve().then(clearStored), Promise.resolve().then(revoke)]);
  return { localCleared: storage.status === 'fulfilled', serverRevoked: server.status === 'fulfilled' };
}

export async function request<T>(base: string, path: string, method = 'GET', body?: unknown, access?: string): Promise<T> {
  const target = new URL(`/api/v1/${path}`, base);
  if (target.origin !== base || !target.pathname.startsWith('/api/v1/')) throw new Error('Invalid account request');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch(target.href, {
      method, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: controller.signal,
      headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(access ? { Authorization: `Bearer ${access}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.url && new URL(response.url).origin !== base) throw new Error('Unexpected account service');
    if (!response.ok) throw new MobileApiError(response.status);
    return (response.status === 204 ? null : await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}
