import assert from 'node:assert/strict';
import { test } from 'node:test';
import { endDeviceSession, parseSession, request, MobileApiError } from './session.ts';

function tokens() {
  return {
    accessToken: 'cma_' + 'a'.repeat(43),
    refreshToken: 'cmr_' + 'r'.repeat(43),
    accessUntil: '2026-11-28T00:15:00Z',
    refreshUntil: '2026-12-28T00:00:00Z',
  };
}

test('device session parsing keeps access and refresh credentials distinct', () => {
  assert.deepEqual(parseSession(tokens()), tokens());
  assert.throws(() => parseSession({ ...tokens(), accessToken: tokens().refreshToken }));
  assert.throws(() => parseSession({ ...tokens(), refreshUntil: '2025-01-01T00:00:00Z' }));
  assert.throws(() => parseSession({ ...tokens(), accessUntil: 'unknown' }));
});

test('private mobile requests send only bearer authorization to the configured origin', async context => {
  const base = 'https://custerra.example';
  context.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, base + '/api/v1/auth/me');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.Authorization, 'Bearer ' + tokens().accessToken);
    assert.equal(init.body, undefined);
    return new Response(JSON.stringify({ username: 'fixture' }));
  });
  assert.deepEqual(await request(base, 'auth/me', 'GET', undefined, tokens().accessToken), { username: 'fixture' });
  await assert.rejects(request(base, '../../unapproved', 'GET', undefined, tokens().accessToken));
});

test('revoked session responses expose the HTTP status without appending private response contents', async context => {
  context.mock.method(globalThis, 'fetch', async () => new Response('Fixture fail detail', { status: 401 }));
  await assert.rejects(request('https://custerra.example', 'auth/me'), failure =>
    failure instanceof MobileApiError && failure.status === 401 && !failure.message.includes('Fixture fail detail'));
});

test('device sign-out clears local credentials even if network revocation fails', async () => {
  let cleared = false;
  assert.deepEqual(await endDeviceSession(async () => { cleared = true; }, async () => {
    throw new Error('Offline');
  }), { localCleared: true, serverRevoked: false });
  assert.equal(cleared, true);
});
