import type { EventCategory, WorldEvent } from './schemas';
import { foldDiacritics } from './text';

type Topic = Pick<WorldEvent, 'title'> &
  Partial<Pick<WorldEvent, 'category' | 'tags' | 'summary' | 'provenance'>> & {
    /** Compact list and search results carry the decision made from the full event. */
    politicalRelevance?: boolean;
  };

const politicalCategories = new Set<EventCategory>([
  'politics',
  'diplomacy',
  'territorial',
  'protest',
  'military',
  'conflict',
]);

// Match a subject independently of the publisher, location or people mentioned.
// Keep the expressions separate so a reference to policy can qualify a story
// filed under any beat, including health, science, disaster relief or finance.
const subjects = [
  // Elections and institutions. A vote, court, party or president alone is ambiguous.
  /\b(?:politics|political|geopolitics|geopolitical|democracy|democratization|impeach\w*|martial law)\b/,
  /\b(?:elections?|electoral|electorate|voters?|ballots?|referendums?|referenda|primaries|presidential|midterms)\b/,
  /\b(?:parliament\w*|senate|legislators?|legislature|lawmakers?|congressional|congressman|congresswoman)\b/,
  /\b(?:city council|local council|municipal council|white house|downing street|prime minister|opposition leader)\b/,
  /\b(?:ruling party|governing coalition|vote of (?:no )?confidence|cabinet reshuffle|military coup|coup d etat)\b/,
  /\b(?:government|cabinet|prime minister|chancellor|mayor|governor) (?:collapses?|resigns?|ousted|sworn in)\b/,
  /\bpresident\b.{0,45}\b(?:sworn in|addresses the nation|state visit|summit|bilateral talks)\b/,
  /\b(?:government formation|forms? (?:a )?(?:new )?government|heads? of state|regime change|foreign affairs|international relations)\b/,
  /\b(?:gop|democrats|republicans|democratic party|labour party|conservative party|opposition parties)\b/,

  // Legislation, public spending and disputed policy.
  /\b(?:legislation|legislative|constitutional|executive orders?|supreme court|high court ruling|state of emergency)\b/,
  /\b(?:civil rights|human rights|voting rights|reproductive rights|gun control|freedom of speech|vaccine mandates?)\b/,
  /\b(?:immigration|asylum|abortion|health care|healthcare|pension|land|tax|police|labor|labour|data privacy|gun) (?:laws?|reform|ban)\b/,
  /\b(?:public|foreign|trade|climate|energy|education|housing|fiscal|monetary|border|drug|defen[cs]e|immigration|health) polic(?:y|ies)\b/,
  /\b(?:government|federal|public|state|national|defen[cs]e) (?:budget|funding|spending|shutdown|debt)\b/,
  /\b(?:tariffs?|minimum wage|carbon tax|tax (?:hikes?|cuts?|increases?|breaks?)|austerity measures|trade unions?)\b/,
  /\b(?:(?:cut|raise|lower|increase) (?:corporate |income )?taxes|tax the rich|strengthen unions|shrink government|privatize public services|deregulate business)\b/,
  /\bcentral bank\b.{0,45}\b(?:rates?|inflation target|monetary)\b/,
  /\b(?:foreign aid|climate accord|emissions (?:rules|limits)|campaign finance|defen[cs]e pact|border controls?)\b/,

  // Diplomacy, territorial disputes, war and civil unrest.
  /\b(?:diploma(?:cy|tic|ts?)|trade ministers?|foreign ministers?|security council|nato|g7|g20)\b/,
  /\b(?:peace (?:talks|deal|accord|plan|negotiations)|cease *fire|peacekeeping|treat(?:y|ies)|trade (?:deal|talks|war|agreement)|bilateral talks|climate summit)\b/,
  /\b(?:imposes?|lifts?|introduces?|tightens?|threatens?|expands?)\b.{0,25}\bsanctions\b/,
  /\b(?:(?:economic|un|eu|us) sanctions|sanctions against|territorial disputes?|border (?:dispute|clashes|standoff)|annexation|sovereignty|secession)\b/,
  /\b(?:independence (?:movement|vote)|protests?|protesters?|demonstrators?|civil unrest|anti government)\b/,
  /\b(?:air *strikes?|shelling|armed conflict|civil war|war crimes?|invasion of|troops?|armed forces|insurgency|rebels?)\b/,
  /\b(?:military|armed|ground|cross border) invasion\b|\b(?:ukraine|gaza|middle east|world) war\b/,
  /\b(?:war|conflict|fighting|hostilities) (?:in|between|against|with)\b|\bmissile (?:attack|strike|test)s?\b/,
  /\b(?:warships?|coast guard|military|army|naval)\b.{0,55}\b(?:standoff|drills?|deploy\w*|patrol\w*|clash\w*|attack\w*|offensive|exercises?|operations?|aid|strikes?|blockade)\b/,

  // Direct political terms used in international feeds.
  /\b(?:elecciones|eleccion presidencial|eleicoes|parlamento|gobierno|governo|gouvernement|assemblee nationale)\b/,
  /\b(?:bundestag|bundestagswahl|regierung|pemilu|pemilihan umum|pemerintah|kebijakan|pilpres)\b/,
  /(?:選挙|选举|選舉|国会|國會|大統領|首相|议会|議會|總統|总统|선거|의회|대통령|البرلمان|انتخابات|выборы|парламент|चुनाव|संसद)/u,
];

const legislativeAction =
  /\b(?:pass(?:es|ed)?|introduc\w+|block(?:s|ed)?|overturn\w*|veto\w*|repeal\w*|sign(?:s|ed)?|propos\w+|debate[sd]?)\b/;
const measure =
  /\b(?:laws?|bills?|regulations?|ordinances?|amendments?|mandates?|reforms?|bans?)\b/;
const authority =
  /\b(?:congress|government|governor|mayor|minister|cabinet|administration|council|authorities|regulators?|school board|senators?)\b/;
const president = /\bpresident\b/;
const privateOffice = /\b(?:company|club|team|bank|association|university|league) president\b/;
const publicAction = [
  /\b(?:approv\w*|propos\w*|pledg\w*|vot\w*|fund\w*|ban(?:s|ned)?|budget\w*|reject\w*|reform\w*|decree\w*|veto\w*)\b/,
  /\b(?:mandat\w*|subsid\w*|deploy\w*|inaugurat\w*|negotiat\w*|sanctions?|spending|regulat\w*|policy|policies|relief package|rules|tax\w*)\b/,
];

function hasPoliticalSubject(raw: string): boolean {
  const text = foldDiacritics(raw)
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
  if (subjects.some((rule) => rule.test(text))) return true;
  // "Officials reported flooding" is attribution. Funding a response is a decision.
  return (
    (legislativeAction.test(text) && measure.test(text)) ||
    ((authority.test(text) || (president.test(text) && !privateOffice.test(text))) &&
      publicAction.some((rule) => rule.test(text)))
  );
}

export function isPoliticallyRelevant(event: Topic): boolean {
  if (event.politicalRelevance !== undefined) return event.politicalRelevance;
  // A single word such as "court", "March", "rally", "summit" or "exercise"
  // can determine the automated news category. Require stronger evidence there.
  const provider = event.provenance?.provider;
  const automatic = provider === 'gdelt' || provider === 'database' || provider === 'wikipedia';
  if (!automatic && event.category && politicalCategories.has(event.category)) return true;
  return (
    hasPoliticalSubject(event.title) ||
    (!!event.summary && hasPoliticalSubject(event.summary)) ||
    !!event.tags?.some(hasPoliticalSubject)
  );
}
