import { describe, expect, it } from 'vitest';
import { interpretQuestion, knowledgeBriefing, warningBriefing, warningInstructionVisible } from '../src/lib/briefing';
import type { Bulletin } from '../src/lib/api/officialWarningApi';

describe('deterministic evidence briefing', () => {
  it('recognizes evidence topics and abstains from unsupported predictions', () => {
    expect(interpretQuestion('Find official flood alerts')).toEqual({ topic: 'official', hazard: 'FLOOD' });
    expect(interpretQuestion('Look up historical hurricanes')?.topic).toBe('history');
    expect(interpretQuestion('Review my saved journey')?.topic).toBe('travel');
    expect(interpretQuestion('Show satellite observations')?.topic).toBe('satellite');
    expect(interpretQuestion('Show latest observations nearby')?.topic).toBe('current');
    expect(interpretQuestion('Can you predict a wildfire?')).toBeNull();
    const earthquakes = interpretQuestion('Can you predict earthquakes?');
    expect(earthquakes?.topic).toBe('methodology');
    expect(knowledgeBriefing(earthquakes!)?.citations[0].url).toContain('usgs.gov');
  });

  it('retrieves preparation excerpts with an agency and review date', () => {
    const result = knowledgeBriefing({ topic: 'preparedness', hazard: 'WILDFIRE' });
    expect(result?.summary).toContain('evacuation');
    expect(result?.citations[0]).toMatchObject({ name: 'National Weather Service', timeLabel: 'Reference checked' });
    expect(knowledgeBriefing({ topic: 'preparedness', hazard: null })?.summary).toContain('specific hazard');
  });

  it('omits old bulletins and applies source expiry and headline matching', () => {
    const checkedAt = '2026-11-27T10:00:00Z';
    const now = Date.parse(checkedAt);
    const notice = { title: 'Fixture flood warning', authority: 'National Weather Service', area: 'Test district', severity: 'Severe',
      language: 'en', instruction: 'Template instruction from source.', issuedAt: checkedAt, expiresAt: '2026-11-27T10:01:00Z',
      sourceUrl: 'https://api.weather.gov/alerts/example' };
    const feed: Bulletin = { coverage: 'PARTIAL', retrievedAt: checkedAt, truncated: false, sourceUrl: 'https://www.weather.gov/', warnings: [
      notice, { ...notice, title: 'Fixture tornado watch' }, { ...notice, expiresAt: checkedAt },
    ]};
    expect(warningBriefing(feed, 'TX', now, 'FLOOD').records?.map(item => item.title)).toEqual([notice.title]);
    expect(warningBriefing(feed, 'TX', now + 120000).records).toEqual([]);
    expect(warningInstructionVisible(notice.expiresAt, checkedAt, now)).toBe(true);
    expect(warningInstructionVisible(notice.expiresAt, checkedAt, now + 60000)).toBe(false);
  });
});

it('routes scoped climate, simulation and multi-hazard questions without guessing results', () => {
  expect(interpretQuestion('Recent flood and wildfire reports')).toEqual({ topic: 'current', hazard: null, hazards: ['FLOOD','WILDFIRE'] });
  expect(interpretQuestion('Show a climate profile')).toEqual({ topic: 'climate', hazard: null });
  expect(interpretQuestion('How does flood simulation work?')).toEqual({ topic: 'simulation', hazard: 'FLOOD' });
});
