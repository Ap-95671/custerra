import { z } from 'zod';

const time = z.iso.datetime({ offset: true });
const sourceUrl = z.url({ protocol: /^https$/, hostname: /^(?:(?:[a-z0-9-]+\.)*weather\.gov|sachet\.ndma\.gov\.in)$/i });
export const bulletinSchema = z.object({
  coverage: z.enum(['PARTIAL', 'UNAVAILABLE']), retrievedAt: time.nullable(), sourceUrl, truncated: z.boolean(),
  warnings: z.array(z.object({ title: z.string(), authority: z.string(), area: z.string(), severity: z.string(),
    instruction: z.string(), language: z.string(), issuedAt: time, expiresAt: time, sourceUrl })).max(30),
});
export type Bulletin = z.infer<typeof bulletinSchema>;
export const officialAreas = [
  ['AL', 'Alabama'],
  ['AK', 'Alaska'],
  ['AS', 'American Samoa'],
  ['AZ', 'Arizona'],
  ['AR', 'Arkansas'],
  ['CA', 'California'],
  ['CO', 'Colorado'],
  ['CT', 'Connecticut'],
  ['DE', 'Delaware'],
  ['DC', 'District of Columbia'],
  ['FL', 'Florida'],
  ['GA', 'Georgia'],
  ['GU', 'Guam'],
  ['HI', 'Hawaii'],
  ['ID', 'Idaho'],
  ['IL', 'Illinois'],
  ['IN', 'Indiana'],
  ['IA', 'Iowa'],
  ['KS', 'Kansas'],
  ['KY', 'Kentucky'],
  ['LA', 'Louisiana'],
  ['ME', 'Maine'],
  ['MD', 'Maryland'],
  ['MA', 'Massachusetts'],
  ['MI', 'Michigan'],
  ['MN', 'Minnesota'],
  ['MS', 'Mississippi'],
  ['MO', 'Missouri'],
  ['MT', 'Montana'],
  ['NE', 'Nebraska'],
  ['NV', 'Nevada'],
  ['NH', 'New Hampshire'],
  ['NJ', 'New Jersey'],
  ['NM', 'New Mexico'],
  ['NY', 'New York'],
  ['NC', 'North Carolina'],
  ['ND', 'North Dakota'],
  ['MP', 'Northern Mariana Islands'],
  ['OH', 'Ohio'],
  ['OK', 'Oklahoma'],
  ['OR', 'Oregon'],
  ['PA', 'Pennsylvania'],
  ['PR', 'Puerto Rico'],
  ['RI', 'Rhode Island'],
  ['SC', 'South Carolina'],
  ['SD', 'South Dakota'],
  ['TN', 'Tennessee'],
  ['TX', 'Texas'],
  ['UT', 'Utah'],
  ['VT', 'Vermont'],
  ['VI', 'U.S. Virgin Islands'],
  ['VA', 'Virginia'],
  ['WA', 'Washington'],
  ['WV', 'West Virginia'],
  ['WI', 'Wisconsin'],
  ['WY', 'Wyoming'],
  ['INDIA', 'India · NDMA SACHET'],
] as const;
const base = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080').replace(/\/$/, '');

export async function getOfficialBulletin(area: string, signal?: AbortSignal): Promise<Bulletin> {
  if (!officialAreas.some(([code]) => code === area)) throw new Error('Choose a supported warning area.');
  const selection = area === 'CA' ? 'california' : area === 'INDIA' ? 'india' : 'nws/' + area;
  const timeout = AbortSignal.timeout(15000);
  const response = await fetch(base + '/api/v1/intelligence/warnings/' + selection, {
    cache: 'no-store', credentials: 'omit', headers: { Accept: 'application/json' },
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
  });
  if (!response.ok) throw new Error('The official warning feed could not be reached.');
  return bulletinSchema.parse(await response.json());
}

export function isFreshBulletin(bulletin: Bulletin, area: string, now: number) {
  const age = bulletin.retrievedAt ? now - Date.parse(bulletin.retrievedAt) : Infinity;
  return bulletin.coverage === 'PARTIAL' && age >= -30000 && age < (area === 'INDIA' ? 180000 : 120000);
}
