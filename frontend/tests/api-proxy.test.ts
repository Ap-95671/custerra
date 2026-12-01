import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, POST } from '../src/app/api/[...path]/route';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('API proxy error correlation', () => {
  it('records a refused upstream without logging request bodies, query strings or supplied headers', async () => {
    vi.stubEnv('BACKEND_INTERNAL_URL', 'http://127.0.0.1:1');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('redacted diagnostic', { cause: { code: 'ECONNREFUSED' } })));
    const response = await POST(new NextRequest('http://localhost/api/v1/intelligence/exposure/population?fixture=private-query', {
      method: 'POST', body: JSON.stringify({ coordinates: 'private-body' }),
      headers: { 'X-Custerra-Correlation-ID': 'untrusted', Cookie: 'session=private-cookie' },
    }));
    const id = response.headers.get('X-Custerra-Correlation-ID');
    expect(response.status).toBe(503);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(JSON.parse(warn.mock.calls[0][0])).toMatchObject({
      event: 'api_proxy_unavailable', requestId: id, routeGroup: 'intelligence/exposure',
      status: 503, reason: 'upstream_transport', code: 'ECONNREFUSED',
    });
    expect(warn.mock.calls[0][0]).not.toMatch(/private-|untrusted|redacted diagnostic/);
  });

  it('passes through an upstream service error with the same correlation identifier', async () => {
    vi.stubEnv('BACKEND_INTERNAL_URL', 'http://backend.test');
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 503 }), { status: 503 }));
    vi.stubGlobal('fetch', fetcher);
    const response = await GET(new NextRequest('http://localhost/api/v1/intelligence/exposure/population'));
    expect(response.status).toBe(503);
    expect(fetcher.mock.calls[0][1].headers.get('X-Custerra-Correlation-ID'))
      .toBe(response.headers.get('X-Custerra-Correlation-ID'));
  });
});
