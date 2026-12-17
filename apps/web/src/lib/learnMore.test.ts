import { BATTLE_EVENTS, HISTORICAL_EVENTS } from '@worldlens/shared/data';
import { describe, expect, it } from 'vitest';
import { learnMoreLink, sourceLine } from './learnMore';

const battle = (id: string) => BATTLE_EVENTS.find((e) => e.id === id)!;
// The Battle of Bayonne: from Wikidata, with its dates set from its Wikipedia article.
const bayonne = battle('wd-Q3485838');
const trafalgar = HISTORICAL_EVENTS.find((e) => e.id === 'hist-battle-of-trafalgar')!;

describe('"Learn more" on a history card', () => {
  it("links a battle's Wikipedia article, not the Wikidata item listed before it", () => {
    expect(bayonne.references[0]?.publisher).toBe('Wikidata');
    expect(learnMoreLink(bayonne)).toEqual({
      href: 'https://en.wikipedia.org/wiki/Battle_of_Bayonne',
      label: 'Read on Wikipedia',
    });
    expect(learnMoreLink(trafalgar)).toEqual({
      href: 'https://en.wikipedia.org/wiki/Battle_of_Trafalgar',
      label: 'Read on Wikipedia',
    });
  });

  it('names Wikidata for a battle without an English article', () => {
    const noArticle = BATTLE_EVENTS.find((e) => !e.wikipediaTitle)!;
    expect(learnMoreLink(noArticle)).toEqual({
      href: `https://www.wikidata.org/wiki/${noArticle.id.slice(3)}`,
      label: 'View on Wikidata',
    });
    expect(learnMoreLink({ references: [] })).toBe(null);
  });

  it('says where the record is from: the curated dataset, or Wikidata and why dates were set', () => {
    expect(sourceLine(trafalgar)).toMatch(/^Dates and summaries are from the WorldLens curated/);
    expect(sourceLine(bayonne)).toMatch(
      /^Wikidata item Q3485838 \(CC0\), snapshot [\d-]+\. Dates set by WorldLens from Wikipedia: a sortie from the besieged city on 14 April 1814/,
    );
    const asIs = BATTLE_EVENTS.find((e) => e.id === 'wd-Q2636580')!; // Battle of Auerstädt
    expect(sourceLine(asIs)).toMatch(/Wikidata item Q2636580 \(CC0\).*Not curated by WorldLens\.$/);
    expect(sourceLine({ provenance: { provider: 'wikidata' } })).toBe(null);
  });
});
