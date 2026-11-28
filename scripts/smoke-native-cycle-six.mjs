#!/usr/bin/env node
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { officialWarnings } from '../mobile/src/hazards.ts';
import { MobileApiError, parseSession, request } from '../mobile/src/session.ts';

const base = process.argv[2];
const url = new URL(base);
if (url.origin !== base || url.hostname !== '127.0.0.1' || url.protocol !== 'http:' || !url.port) {
  throw new Error('Use a disposable loopback preview origin.');
}

async function register() {
  const credentials = {
    username: 'native_test_' + randomBytes(10).toString('hex'),
    password: randomBytes(24).toString('base64url'),
  };
  const csrf = await fetch(base + '/api/v1/auth/csrf');
  assert.equal(csrf.status, 200);
  const { headerName, token } = await csrf.json();
  const cookie = csrf.headers.getSetCookie().map(value => value.split(';', 1)[0]).join('; ');
  const registration = await fetch(base + '/api/v1/auth/register', {
    method: 'POST',
    headers: { [headerName]: token, Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  });
  assert.equal(registration.status, 201);
  return {
    credentials,
    session: parseSession(await request(base, 'auth/native/session', 'POST', credentials)),
  };
}

function withSession(account, path, method = 'GET', data) {
  return request(base, path, method, data, account.session.accessToken);
}

async function cleanup(account) {
  if (!account) return;
  await withSession(account, 'auth/account/delete', 'POST', { password: account.credentials.password });
  await assert.rejects(withSession(account, 'auth/me'), failure => failure instanceof MobileApiError && failure.status === 401);
}

let owner;
let outsider;
try {
  owner = await register();
  outsider = await register();
  const place = await withSession(owner, 'locations', 'POST', {
    name: 'Synthetic native place', latitude: 38.9, longitude: -77.02, radiusKm: 100, days: 7,
  });
  assert.deepEqual((await withSession(owner, 'locations')).map(saved => saved.id), [place.id]);
  assert.deepEqual(await withSession(outsider, 'locations'), []);
  await assert.rejects(withSession(outsider, 'locations/' + place.id),
    failure => failure instanceof MobileApiError && failure.status === 404);
  await assert.rejects(request(base, 'locations'), failure => failure instanceof MobileApiError && failure.status === 401);

  const previous = owner.session.accessToken;
  owner.session = parseSession(await request(base, 'auth/native/refresh', 'POST', { refreshToken: owner.session.refreshToken }));
  await assert.rejects(request(base, 'locations', 'GET', undefined, previous),
    failure => failure instanceof MobileApiError && failure.status === 401);
  await withSession(owner, 'locations/' + place.id, 'DELETE');
  assert.deepEqual(await withSession(owner, 'locations'), []);
  const india = await officialWarnings(base, 'India', AbortSignal.timeout(6000));
  assert.equal(india.coverage, 'UNAVAILABLE');
  assert.deepEqual(india.warnings, []);
  console.log('Native watchlist ownership, token rotation and disabled official-source coverage passed through Next.js and Spring.');
} finally {
  await Promise.all([cleanup(owner), cleanup(outsider)]);
}
