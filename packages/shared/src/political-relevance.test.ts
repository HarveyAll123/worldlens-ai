import { describe, expect, it } from 'vitest';
import { isPoliticallyRelevant } from './political-relevance';
import type { EventCategory } from './schemas';

describe('political relevance', () => {
  const fromFeed = (category: EventCategory, title: string, summary?: string) =>
    isPoliticallyRelevant({
      category,
      title,
      summary,
      provenance: { provider: 'gdelt' },
    });

  it.each([
    ['politics', 'Premier League fans vote for the goal of the season'],
    ['politics', 'Company president retires after 30 years'],
    ['politics', 'Club president approves spending on new stadium'],
    ['politics', 'Tennis star returns to court in March'],
    ['society', 'Ottawa Senators win the final'],
    ['society', 'Actor becomes luxury brand ambassador'],
    ['military', 'Moderate exercise associated with better sleep'],
    ['protest', 'Shares rally on stronger earnings in March'],
    ['diplomacy', 'Climbers reach the summit of Everest'],
    ['diplomacy', 'Two companies sign a licensing agreement'],
    ['conflict', 'Three killed in a road accident'],
    ['conflict', 'Child recovering from dog attack'],
    ['economy', 'Oil prices fall as demand drops'],
    ['science', 'Research vessel completes Arctic sea-ice survey'],
    ['health', 'Trial reports promising results for a new vaccine'],
    ['disaster', 'Government officials report earthquake damage on the coast'],
    ['humanitarian', 'Volunteers distribute emergency supplies after flooding'],
  ] as const)('omits %s when the story is %s', (category, title) => {
    expect(fromFeed(category, title)).toBe(false);
  });

  it.each([
    ['politics', 'Voters choose a new president in runoff election'],
    ['politics', 'President addresses the nation after the floods'],
    ['diplomacy', 'Regional leaders meet for bilateral talks'],
    ['economy', 'EU sanctions hit oil exports'],
    ['science', 'How data privacy laws affect new apps'],
    ['society', 'City council approves a new bus route'],
    ['economy', 'Trade ministers meet over shipping disruptions'],
    ['science', 'Parliament debates new limits on carbon emissions'],
    ['health', 'Public health officials debate vaccine mandates'],
    ['disaster', 'Government approves emergency funding after earthquake'],
    ['humanitarian', 'Lawmakers debate new refugee policy'],
    ['diplomacy', 'Regional leaders reopen peace talks'],
    ['military', 'Naval drills begin in the strait'],
    ['conflict', 'Ceasefire talks resume following airstrikes'],
    ['other', 'Protesters oppose stricter immigration rules'],
    ['other', 'El parlamento debate la reforma electoral'],
    ['other', '市長選挙の結果が発表された'],
    ['other', 'Pemerintah meluncurkan kebijakan baru'],
  ] as const)('includes %s when the story is %s', (category, title) => {
    expect(fromFeed(category, title)).toBe(true);
  });

  it('uses the full event context for a compact title, including tags and policy in the summary', () => {
    const title = 'Rebuilding after the floods';
    expect(fromFeed('disaster', title)).toBe(false);
    expect(fromFeed('disaster', title, 'The governor vetoed the emergency relief package.')).toBe(
      true,
    );
    expect(isPoliticallyRelevant({ title, tags: ['elections'] })).toBe(true);
    expect(isPoliticallyRelevant({ title, politicalRelevance: true })).toBe(true);
    expect(isPoliticallyRelevant({ title: 'Elections', politicalRelevance: false })).toBe(false);
  });

  it('retains curated political and geopolitical history while leaving routine history alone', () => {
    const event = { title: 'A change in the north', provenance: { provider: 'curated' } as const };
    expect(isPoliticallyRelevant({ ...event, category: 'territorial' })).toBe(true);
    expect(isPoliticallyRelevant({ ...event, category: 'politics' })).toBe(true);
    expect(isPoliticallyRelevant({ ...event, category: 'science' })).toBe(false);
  });
});
