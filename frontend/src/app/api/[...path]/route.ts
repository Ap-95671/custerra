import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const correlationHeader = 'X-Custerra-Correlation-ID';

function routeGroup(path: string) {
  const groups = ['intelligence/exposure', 'intelligence', 'journeys', 'auth', 'organizations', 'locations', 'b2b'];
  return groups.find(group => path === `/api/v1/${group}` || path.startsWith(`/api/v1/${group}/`)) ?? 'other';
}

async function proxy(request: NextRequest) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/v1/')) return Response.json({ status: 404, error: 'Not Found' }, { status: 404 });

  const requestId = randomUUID();
  const started = performance.now();
  const outgoing = new Headers({ 'Cache-Control': 'no-store', [correlationHeader]: requestId });
  function unavailable(reason: string, code?: string) {
    console.warn(JSON.stringify({
      event: 'api_proxy_unavailable', requestId, status: 503,
      routeGroup: routeGroup(url.pathname), method: request.method,
      durationMs: Math.round(performance.now() - started), reason, code,
    }));
    return Response.json({ status: 503, error: 'Service Unavailable', message: 'The API is temporarily unavailable.' },
      { status: 503, headers: outgoing });
  }

  const internal = process.env.BACKEND_INTERNAL_URL ?? (process.env.BACKEND_HOST ? `http://${process.env.BACKEND_HOST}:8080` : undefined);
  if (!internal) return unavailable('not_configured');

  let body: Uint8Array<ArrayBuffer> | undefined;
  if (request.body) {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.length;
        if (size > 1_048_576) {
          void reader.cancel().catch(() => {});
          return Response.json({ status: 413, error: 'Payload Too Large' }, { status: 413, headers: outgoing });
        }
        chunks.push(part.value);
      }
    } catch {
      return Response.json({ status: 400, error: 'Bad Request' }, { status: 400, headers: outgoing });
    } finally {
      reader.releaseLock();
    }
    body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.length;
    }
  }

  const headers = new Headers({ [correlationHeader]: requestId });
  for (const name of ['content-type', 'accept', 'cookie', 'authorization', 'x-csrf-token']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const target = new URL(url.pathname + url.search, internal);
    const response = await fetch(target, {
      method: request.method, headers, body, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(40000),
    });
    for (const name of ['content-type', 'content-disposition', 'retry-after', 'x-request-id', 'x-custerra-environment']) {
      const value = response.headers.get(name);
      if (value) outgoing.set(name, value);
    }
    for (const cookie of response.headers.getSetCookie()) outgoing.append('Set-Cookie', cookie);
    return new Response(response.body, { status: response.status, headers: outgoing });
  } catch (failure) {
    const reason = failure instanceof Error && failure.name === 'TimeoutError' ? 'upstream_timeout' : 'upstream_transport';
    const cause = failure instanceof Error ? failure.cause : undefined;
    const code = cause && typeof cause === 'object' && 'code' in cause && typeof cause.code === 'string'
      && /^[A-Z_0-9]{1,50}$/.test(cause.code) ? cause.code : undefined;
    return unavailable(reason, code);
  }
}

export { proxy as GET, proxy as POST, proxy as PATCH, proxy as DELETE, proxy as PUT, proxy as OPTIONS, proxy as HEAD };
