import type { Participant } from '@worldlens/shared';
import { findCountry, normalizeName } from '@worldlens/shared/geo-data';
import { activeOn, type OhmPolity } from '../globe/ohm';
import type { CountryMark, CountrySelection } from '../state/store';

export type ParticipantTarget = Pick<CountrySelection, 'name' | 'label' | 'bbox'> & {
  mark: CountryMark;
};

// Different names for the same participant in the event and the dated borders index.
// Only a version in force on the displayed day can match.
const aliases: Record<string, string[]> = {
  'first french empire': ['French Empire', 'French Republic (Empire)'],
  'french first republic': ['French Republic'],
  'french third republic': ['French Republic'],
  'bourbon restoration in france': ['Kingdom of France'],
  'july monarchy': ['Kingdom of France'],
  'vichy france': ['French State'],
  'german empire': ['German Reich'],
  'nazi germany': ['German Reich'],
  'confederate states of america': ['Confederate States'],
  union: ['United States'],
  'first empire of haiti': ['Empire of Haiti'],
  'centralist republic of mexico': ['Mexico'],
  'second federal republic of mexico': ['Mexico'],
  'kingdom of spain': ['Spain'],
  'spain under the restoration': ['Spain'],
  'first spanish republic': ['Spain'],
  'second spanish republic': ['Spain'],
  'first portuguese republic': ['Portugal'],
  'second polish republic': ['Poland'],
  'polish people s republic': ['Poland'],
  'kingdom of bulgaria': ['Tsardom of Bulgaria'],
  'kingdom of italy': ['Italy'],
  'federal state of austria': ['Austria'],
  'russian provisional government': ['Russian Republic'],
  'qajar iran': ['Persia'],
  'ba athist iraq': ['Iraq'],
  'sheikhdom of kuwait': ['Protectorate of Kuwait'],
  'qing dynasty': ['Qing'],
  'republic of china': ['China'],
  'united kingdom': ['United Kingdom of Great Britain and Ireland'],
  'united states of america': ['United States'],
  'united kingdom of the netherlands': ['Kingdom of the Netherlands'],
  'new zealand': ['Dominion of New Zealand'],
  canada: ['Dominion of Canada'],
  pakistan: ['Dominion of Pakistan'],
  india: ['Dominion of India'],
  syria: ['Syrian Arab Republic', 'Syrian Republic', 'State of Syria'],
  egypt: ['United Arab Republic', 'Republic of Egypt', 'Kingdom of Egypt', 'Sultanate of Egypt'],
  china: ["People's Republic of China"],
  taiwan: ['Republic of China'],
  france: [
    'French Republic',
    'Kingdom of France',
    'French Republic (Empire)',
    'French Empire',
    'Second French Empire',
  ],
  germany: ['German Reich'],
  netherlands: ['Kingdom of the Netherlands'],
};

export function datedCountries(polities: OhmPolity[], day: string) {
  return new Map(activeOn(polities, day).map((p) => [normalizeName(p.name), p]));
}

export function participantCountry(
  participant: Participant,
  dated: Map<string, OhmPolity> | null,
  allowModern: boolean,
): ParticipantTarget | null {
  if (participant.type !== 'country' && participant.type !== 'state') return null;
  const name = participant.name
    .replace(/\s*\(scenario\)$/i, '')
    .replace(/\s*\((?:PRC|Seventh Coalition|Union|Republic of China)\)$/i, '')
    .replace(/^Republic of China \(Taiwan\)$/i, 'Taiwan')
    .trim();
  if (dated) {
    const key = normalizeName(name);
    const alternatives = Object.hasOwn(aliases, key) ? aliases[key] : undefined;
    const polity =
      dated.get(key) ?? alternatives?.map((a) => dated.get(normalizeName(a))).find(Boolean);
    if (polity) return { mark: polity, name: polity.name, label: polity.label, bbox: polity.bbox };
  }
  if (!allowModern) return null;
  const country = findCountry(name);
  if (!country) return null;
  const [w, s, e, n] = country.bbox;
  return {
    mark: country.iso3,
    name: country.name,
    label: country.label ?? [(w + e) / 2, (s + n) / 2],
    bbox: country.bbox,
  };
}
