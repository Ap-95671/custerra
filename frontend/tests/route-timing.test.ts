import { expect, test } from 'vitest';
import { warningTiming } from '../src/lib/utils/routeTiming';
import type { RouteExposure } from '../src/types/intelligence';

const item = {
  event: { source: 'NWS', issuedAt: '2026-11-27T06:00:00Z', effectiveAt: '2026-11-27T07:00:00Z',
    expiresAt: '2026-11-27T11:00:00Z', attributes: { ends: '2026-11-27T10:00:00Z' } },
  state: 'CURRENT', spatial: { intersects: true },
} as RouteExposure['items'][number];

test('trip window compares only current official polygon evidence and respects its published end', () => {
  expect(warningTiming(item, Date.parse('2026-11-27T06:00:00Z'), 1800)).toBe('before');
  expect(warningTiming(item, Date.parse('2026-11-27T08:00:00Z'), 1800)).toBe('overlaps');
  expect(warningTiming(item, Date.parse('2026-11-27T10:30:00Z'), 1800)).toBe('after');
  expect(warningTiming({ ...item, state: 'EXPIRED' }, Date.parse('2026-11-27T06:00:00Z'), 1800)).toBe('unavailable');
});
