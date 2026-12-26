/**
 * Supplement to the publisher directory. From English Wikipedia contributors, CC BY-SA 4.0
 * https://creativecommons.org/licenses/by-sa/4.0/. Each revision's permanent link is
 * https://en.wikipedia.org/wiki/Special:PermanentLink/<revision>. The revision links to
 * the article history and contributors. This table is distributed under the same licence.
 *
 * Only the explicit, cited spectrum term in the newspaper infobox's political_position
 * field, matched by the outlet's Wikidata item. Skip ranges, disputed or uncited labels,
 * and historical positions. Other text (ideology, party, etc.) is never mapped to a score.
 * The field's spelling is preserved, then normalised to the app's categories below.
 */
import type { PoliticalRating } from '@worldlens/shared';

const categories = {
  'Center-left': 'CENTER-LEFT',
  'Centre-left': 'CENTER-LEFT',
  Centre: 'CENTER',
  Centrism: 'CENTER',
  'Centre-right': 'CENTER-RIGHT',
  'Right-wing': 'RIGHT',
  Mixed: 'MIXED',
} as const;

const positions: Record<string, [term: keyof typeof categories, revision: number]> = {
  Q1190886: ['Centre', 1388336441], // The Japan Times
  Q210534: ['Right-wing', 1389927392], // Daily Mail
  Q1077694: ['Centre-right', 1388220865], // Nihon Keizai Shimbun
  Q1478700: ['Centre-right', 1388483074], // The Australian
  Q1810152: ['Centre-right', 1388161885], // The West Australian
  Q50009: ['Center-left', 1392029876], // El País
  Q921217: ['Centre-right', 1377203740], // El Mundo
  Q1628345: ['Centre-right', 1373303000], // O Estado de S. Paulo
  Q1757086: ['Centre', 1366680833], // Público
  Q7753866: ['Mixed', 1381281175], // Newcastle Herald
  Q6449319: ['Centre', 1392463518], // The Times of Israel
  Q5231221: ['Center-left', 1384279495], // Nishinippon Shimbun
  Q2164678: ['Centrism', 1392053548], // Rzeczpospolita
  Q63812: ['Centre-right', 1387429861], // Scotland on Sunday
  Q1384864: ['Centre-right', 1334077860], // Expresso
  Q906959: ['Center-left', 1385799821], // Chugoku Shimbun
  Q639774: ['Center-left', 1384279366], // Kahoku Shimpō
};

export function newspaperPosition(qid: string): PoliticalRating | null {
  if (!Object.hasOwn(positions, qid)) return null;
  const [statement, revision] = positions[qid]!;
  return {
    value: categories[statement],
    statement,
    methodology:
      'The English Wikipedia newspaper infobox cites this position for the publisher. WorldLens normalises the label to the spectrum shown here. The entry is community-edited and does not assess the article or event.',
    source: 'Wikipedia contributors (CC BY-SA 4.0)',
    sourceUrl: `https://en.wikipedia.org/wiki/Special:PermanentLink/${revision}`,
    confidence: 'low',
    lastReviewed: '2026-12-21',
    illustrative: false,
  };
}
