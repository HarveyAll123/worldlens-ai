import { describe, expect, it } from 'vitest';
import { PoliticalRatingSchema } from '@worldlens/shared';
import { unknownSource } from '../pipeline/normalize';
import { CROSSWIRE } from './crosswire';
import { describePublishers } from './publishers';

describe('Crosswire publisher comparisons', () => {
  it('uses only explicit comparisons for exact domains with no stronger rating', async () => {
    const entries = Object.keys(CROSSWIRE).map((host) => unknownSource(host, null));
    const { sources } = await describePublishers(entries);
    for (const source of sources) {
      const r = PoliticalRatingSchema.parse(source.rating);
      expect(r.value).not.toBe('UNRATED');
      if (r.source?.startsWith('Crosswire')) {
        expect(['LEFT', 'RIGHT']).toContain(r.value);
        expect(r.confidence).toBe('low');
        expect(r.sourceUrl).toMatch(/^https:\/\/crosswire.online\/outlet\/[a-z0-9-]+$/);
      }
    }
    expect(sources.find((s) => s.domain === 'npr.org')?.rating.source).toContain('Crosswire');
    expect(sources.find((s) => s.domain === 'theguardian.com')?.rating.source).toContain(
      'Wikidata',
    );
  });
  it('never treats the default center category, a different host or a synthetic story as rated', async () => {
    const { sources } = await describePublishers([
      unknownSource('bbc.co.uk', null),
      unknownSource('other.npr.org', null),
      { ...unknownSource('npr.org', null), isDemo: true },
    ]);
    expect(sources.every((s) => s.rating.value === 'UNRATED')).toBe(true);
  });
});
