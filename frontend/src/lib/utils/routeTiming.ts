import type { RouteExposure } from '../../types/intelligence';

type Item = RouteExposure['items'][number];
export type RouteTiming = 'overlaps' | 'before' | 'after' | 'unavailable';

export function warningTiming(item: Item, departureMs: number, durationSeconds: number): RouteTiming {
  if (!Number.isFinite(departureMs) || !Number.isFinite(durationSeconds) || durationSeconds <= 0
    || (item.event.source !== 'NWS' && item.event.source !== 'SACHET') || item.state !== 'CURRENT' || !item.spatial.intersects) {
    return 'unavailable';
  }
  const issued = Date.parse(item.event.issuedAt);
  const effective = Date.parse(item.event.effectiveAt ?? item.event.issuedAt);
  const expires = item.event.expiresAt ? Date.parse(item.event.expiresAt) : NaN;
  if (!Number.isFinite(expires) || !Number.isFinite(effective) || !Number.isFinite(issued) || expires <= Math.max(issued,effective)) {
    return 'unavailable';
  }
  const eventEnd = item.event.attributes.ends ? Date.parse(item.event.attributes.ends) : Infinity;
  const until = Math.min(expires,Number.isFinite(eventEnd) ? eventEnd : expires);
  const start = Math.max(issued,effective);
  if (until <= start) return 'unavailable';
  const arrival = departureMs + durationSeconds*1000;
  if (departureMs >= until) return 'after';
  if (arrival < start) return 'before';
  return 'overlaps';
}
