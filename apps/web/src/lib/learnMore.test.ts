import { BATTLE_EVENTS, HISTORICAL_EVENTS } from '@worldlens/shared/data';
import { describe, expect, it } from 'vitest';
import { learnMoreLink } from './learnMore';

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
});
