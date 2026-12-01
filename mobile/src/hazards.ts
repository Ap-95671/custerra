export type Point = { latitude: number; longitude: number };
export type Evidence = { id: string; title: string; source: string; sourceUrl: string; kind: string; state: string;
  updatedAt: string; point?: Point };
export type Feed = { items: Evidence[]; coverage: string; retrievedAt: string; limitations: string[] };
export type OfficialWarning = {
  title: string; authority: string; area: string; severity: string; instruction: string;
  language: string; issuedAt: string; expiresAt: string; sourceUrl: string;
};
export type Bulletin = { warnings: OfficialWarning[]; coverage: string; retrievedAt: string | null; sourceUrl: string; truncated: boolean };

export function origin(value: string | undefined, development: boolean) {
  if (!value) throw new Error('ORIGIN_MISSING');
  const url = new URL(value);
  const local = ['localhost','127.0.0.1','10.0.2.2','[::1]'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(development && local && url.protocol === 'http:'))) throw new Error('ORIGIN_INVALID');
  return url.origin;
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function point(latitude: unknown, longitude: unknown): Point | undefined {
  if (typeof latitude !== 'number' || typeof longitude !== 'number' || !Number.isFinite(latitude) || !Number.isFinite(longitude)
      || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return;
  return { latitude, longitude };
}

export function https(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Invalid source links remain text. */ }
}

export function parse(value: unknown): Feed {
  const payload = object(value);
  if (!Array.isArray(payload.items) || typeof payload.coverageStatus !== 'string' ||
      typeof payload.retrievedAt !== 'string' || !Number.isFinite(Date.parse(payload.retrievedAt)))
    throw new Error('INVALID_FEED');
  const items = payload.items.slice(0, 100).flatMap(raw => {
    const item = object(raw);
    const { id, title, source, sourceUrl, informationType, updatedAt, geometry } = object(item.event);
    if (typeof id !== 'string' || typeof title !== 'string' || typeof source !== 'string' || typeof sourceUrl !== 'string'
        || typeof informationType !== 'string' || typeof updatedAt !== 'string' || typeof item.state !== 'string') return [];
    const { type, coordinates } = object(geometry);
    return [{ id: source + '/' + id, title, source, sourceUrl, kind: informationType, state: item.state, updatedAt,
      point: type === 'Point' && Array.isArray(coordinates) ? point(coordinates[1], coordinates[0]) : undefined }];
  });
  return { items, coverage: payload.coverageStatus, retrievedAt: payload.retrievedAt,
    limitations: Array.isArray(payload.limitations) ? payload.limitations.filter(value => typeof value === 'string') : [] };
}

export async function nearby(base: string, location: Point, signal: AbortSignal): Promise<Feed> {
  const url = new URL('/api/v1/intelligence/nearby',base);
  url.search = new URLSearchParams({ latitude: String(location.latitude), longitude: String(location.longitude), radiusKm:'100', days:'7' }).toString();
  const response = await fetch(url.href,{ signal, credentials:'omit', redirect:'error', headers:{ Accept: 'application/json' } });
  if (!response.ok) throw new Error('FEED_UNAVAILABLE');
  return parse(await response.json());
}

export function parseBulletin(value: unknown): Bulletin {
  const bulletin = object(value);
  const { coverage, retrievedAt, sourceUrl, truncated, warnings } = bulletin;
  if (typeof coverage !== 'string' || typeof sourceUrl !== 'string' || typeof truncated !== 'boolean' ||
      (retrievedAt !== null && (typeof retrievedAt !== 'string' || !Number.isFinite(Date.parse(retrievedAt)))) ||
      !Array.isArray(warnings) || warnings.length > 30) {
    throw new Error('INVALID_BULLETIN');
  }
  return { coverage, retrievedAt, sourceUrl, truncated, warnings: warnings.map(raw => {
    const { title, authority, area, severity, instruction, language, issuedAt, expiresAt, sourceUrl } = object(raw);
    if (typeof title !== 'string' || typeof authority !== 'string' || typeof area !== 'string' ||
        typeof severity !== 'string' || typeof instruction !== 'string' || typeof language !== 'string' ||
        typeof issuedAt !== 'string' || !Number.isFinite(Date.parse(issuedAt)) ||
        typeof expiresAt !== 'string' || !Number.isFinite(Date.parse(expiresAt)) || typeof sourceUrl !== 'string') {
      throw new Error('INVALID_WARNING');
    }
    return { title, authority, area, severity, instruction, language, issuedAt, expiresAt, sourceUrl };
  }) };
}

export async function officialWarnings(base: string, area: string, signal: AbortSignal): Promise<Bulletin> {
  if (area !== 'India' && !/^[A-Z]{2}$/.test(area)) throw new Error('INVALID_WARNING_AREA');
  const path = area === 'India' ? 'india' : `nws/${area}`;
  const url = new URL(`/api/v1/intelligence/warnings/${path}`, base);
  const response = await fetch(url.href, { signal, credentials: 'omit', redirect: 'error', headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('WARNINGS_UNAVAILABLE');
  return parseBulletin(await response.json());
}
