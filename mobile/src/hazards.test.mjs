import assert from 'node:assert/strict';
import test from 'node:test';
import { https, origin, parse, parseBulletin, point } from './hazards.ts';

test('mobile network configuration requires HTTPS except in loopback development', () => {
  assert.equal(origin('https://example.org',false),'https://example.org');
  assert.equal(origin('http://10.0.2.2:3001',true),'http://10.0.2.2:3001');
  assert.throws(() => origin('http://10.0.2.2:3001',false));
  assert.throws(() => origin('https://example.org/private',false));
  assert.equal(https('https://user@example.org/warning'),undefined);
  assert.equal(point(91,-181),undefined);
});

test('official source text and missing geometry stay distinct in the native view', () => {
  const warning = {
    id:'warning', title:'Official warning α', source:'NWS', sourceUrl:'https://www.weather.gov/',
    informationType:'OFFICIAL_WARNING', updatedAt:'2026-11-27T00:00:00Z',
  };
  const result = parse({ coverageStatus:'PARTIAL', retrievedAt:'2026-11-27T00:10:00Z',
    items:[{ event:warning, state:'ACTIVE' }, {
      event:{ ...warning, id:'point', geometry:{ type:'Point', coordinates:[-76.85,39.2] } },
      state:'ACTIVE',
    }],
  });
  assert.equal(result.coverage,'PARTIAL');
  assert.equal(result.items[0].point,undefined);
  assert.equal(result.items[0].title,'Official warning α');
  assert.deepEqual(result.items[1].point,{ latitude:39.2, longitude:-76.85 });
  assert.throws(() => parse({ items:[] }));
});

test('official warning details preserve the original instruction, source language and timestamps', () => {
  const warning = {
    title: 'बाढ़ की चेतावनी', authority: 'Publisher', area: 'Source district', severity: 'Severe',
    instruction: '  Original instruction\nNext line.  ', language: 'hi',
    issuedAt: '2026-11-28T00:00:00Z', expiresAt: '2026-11-28T02:00:00Z',
    sourceUrl: 'https://example.org/warnings/one',
  };
  const fixture = { coverage: 'PARTIAL', retrievedAt: '2026-11-28T00:20:00Z',
    sourceUrl: 'https://example.org/warnings', truncated: true, warnings: [warning] };
  assert.deepEqual(parseBulletin(fixture), fixture);
  assert.throws(() => parseBulletin({ ...fixture, warnings: [{ ...warning, expiresAt: 'invalid' }] }));
  assert.throws(() => parseBulletin({ ...fixture, warnings: Array.from({ length: 31 }, () => warning) }));
});

test('unavailable bulletin coverage remains distinct from an available empty result', () => {
  const empty = { coverage: 'UNAVAILABLE', retrievedAt: null, warnings: [], truncated: false, sourceUrl: 'https://example.org' };
  assert.deepEqual(parseBulletin(empty), empty);
  assert.equal(parseBulletin({ ...empty, coverage: 'PARTIAL', retrievedAt: '2026-11-28T00:20:00Z' }).coverage, 'PARTIAL');
});
