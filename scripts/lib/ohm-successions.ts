import type { PolityRow } from './ohm-patches';

// A change of government can have two names on exactly the same OHM ways.
// Use the dated transition on one of the two records. Ends are exclusive.
const HANDOVERS = [
  // Termination of special treaty relations with Britain.
  // https://treaties.un.org/doc/Publication/UNTS/Volume%20814/v814.pdf#page=46
  ['Protectorate of Bahrain', '1868', '1971-08-15', 'Bahrain', '1971', '1971-08-15'],
  // https://treaties.un.org/doc/Publication/UNTS/Volume%20824/v824.pdf#page=108
  ['Protectorate of Qatar', '1916-11-03', '1971-09-03', 'Qatar', '1971', '1971-09-03'],
  // Daud abolished the monarchy and proclaimed the republic on the day of the coup.
  // https://history.state.gov/historicaldocuments/frus1969-76ve08/d4
  [
    'Kingdom of Afghanistan',
    '1926-06-09',
    '1973-07-17',
    'Republic of Afghanistan',
    '1973',
    '1973-07-17',
  ],
  // Independence on 26 June.
  // https://www.diplomatie.gouv.fr/fr/information-par-pays/madagascar/presentation-de-madagascar
  [
    'Colony of Madagascar',
    '1955-08-06',
    '1960-06-28',
    'Malagasy Republic',
    '1960-06-26',
    '1960-06-26',
  ],
  // Date of the declaration of independence.
  // https://history.state.gov/countries/jordan
  ['Emirate of Transjordan', '1920-08-10', '1946-06-17', 'Transjordan', '1946-05-25', '1946-05-25'],
  // Show the commission from its inauguration until union with Canada.
  // https://www.heritage.nf.ca/articles/politics/commission-of-government.php
  [
    'Dominion of Newfoundland',
    '1927-03-11',
    '1949-03-31',
    'Commission Government of Newfoundland',
    '1934-02-16',
    '1934-02-16',
  ],
] as const;

function sameWays(a: PolityRow, b: PolityRow): boolean {
  return a[6].length > 0 && a[6].length === b[6].length && a[6].every((d, i) => d === b[6][i]);
}

export function patchSuccessions(rows: PolityRow[], settled: Set<PolityRow>, log: string[]): void {
  // The two entries describe the same purchase area, with different treaty
  // dates. The administrative timeline uses the New Orleans transfers.
  const louisiana = rows.find(([n]) => n === 'French Louisiana');
  const colony = rows.find(([n, s]) => n === 'Colony of Louisiana' && s === '1801-03-21');
  if (louisiana && colony && sameWays(louisiana, colony)) {
    rows.splice(rows.indexOf(colony), 1);
    log.push('Consolidate the overlapping Louisiana entries on the same OHM perimeter.');
  }
  for (const [before, start, end, after, from, day] of HANDOVERS) {
    const old = rows.find(([n, s, e]) => n === before && s === start && (e === end || e === day));
    const next = rows.find(([n, s]) => n === after && (s === from || s === day));
    if (!old || !next || !sameWays(old, next)) continue;
    settled.add(old);
    if (old[2] === day && next[1] === day) continue;
    old[2] = day;
    next[1] = day;
    log.push(`${before} → ${after} on ${day}. Show one administration on the shared outline.`);
  }

  // The military government transferred power to a civilian president on
  // 29 May 1999. The neutral Nigeria row covers both administrations.
  // https://2009-2017.state.gov/j/drl/rls/hrrpt/1999/265.htm
  const nigeria = rows.find(([n, s, e]) => n === 'Nigeria' && s === '1998-01-01' && e === null);
  const third = rows.find(
    ([n, s, e]) => n === 'Third Nigerian Republic' && s === '1998-01-01' && e === '1999-05-29',
  );
  if (nigeria && third && sameWays(nigeria, third)) {
    rows.splice(rows.indexOf(third), 1);
    log.push(
      'Keep Nigeria alone on the 1998 outline. The military government remained in power until 29 May 1999.',
    );
  }

  // Ghana's three constituent outlines must all end on the same day to
  // avoid a day of missing territory or duplicate coverage at independence.
  // https://www.legislation.gov.uk/ukpga/Eliz2/5-6/6/pdfs/ukpga_19570006_en.pdf#page=1
  const day = '1957-03-06';
  const late = '1957-03-07';
  const ashanti = rows.find(
    ([n, s, e]) => n === 'Colony of Ashanti' && s === '1901-09-26' && e === day,
  );
  const duplicate = rows.find(
    ([n, s, e]) => n === 'Ashanti Colony' && s === '1901-09-26' && e === late,
  );
  const coast = rows.find(
    ([n, s, e]) => n === 'Gold Coast Colony' && s === '1956-12-11' && (e === day || e === late),
  );
  const north = rows.find(
    ([n, s, e]) => n === 'Northern Territories' && s === '1901-09-26' && (e === day || e === late),
  );
  const ghana = rows.find(([n, s]) => n === 'Ghana' && (s === day || s === late));
  if (!ashanti || !coast || !north || !ghana) return;
  if (duplicate) {
    if (!sameWays(ashanti, duplicate)) return;
    rows.splice(rows.indexOf(duplicate), 1);
    log.push(
      'Remove the second Ashanti Colony outline covering the same territory as Colony of Ashanti.',
    );
  }
  if (ghana[1] !== day || coast[2] !== day || north[2] !== day) {
    ghana[1] = coast[2] = north[2] = day;
    log.push(
      'Ghana succeeds the Gold Coast Colony, Ashanti and the Northern Territories on 6 March 1957.',
    );
  }
  for (const row of [ashanti, coast, north]) settled.add(row);
}
