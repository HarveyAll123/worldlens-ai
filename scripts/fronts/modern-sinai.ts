import type { TheatreSource } from './types';

export const SINAI_CAMPAIGN: TheatreSource = {
  id: 'sinai-1956',
  name: 'Sinai and Gaza, Operation Kadesh',
  war: 'Suez Crisis',
  conflictId: 'conflict-arab-israeli',
  sideA: 'Israel',
  sideB: 'Egypt',
  start: '1956-10-29',
  end: '1956-11-06',
  horizonDays: 1,
  maxEdgeKm: 185,
  colorA: 'israel',
  colorB: 'egypt',
  politiesA: '^israel$',
  // Keep the captured ground in the same colour when OHM changes the
  // administrative label on 3 November, the day Khan Yunis fell.
  politiesB: '^(republic of egypt|all-palestine government|israeli occupation of gaza)$',
  sources: [
    'https://digitallibrary.un.org/record/855721/files/A_9801-EN.pdf#page=6',
    'https://www.gov.il/en/pages/the-sinai-campaign-1956-28-aug-2008',
    'https://nsarchive.gwu.edu/sites/default/files/documents/20515408/doc-5-cna-suez-1956.pdf#page=52',
    'https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/sinai-campaign',
    'https://www.idf.il/en/mini-sites/wars-and-operations/what-was-the-1956-sinai-campaign/',
    'https://www.armyupress.army.mil/Portals/7/combat-studies-institute/csi-books/scouts_out.pdf#page=141',
    'https://www.idf.il/media/rsbj4lxr/%D7%99%D7%A1%D7%95%D7%93%D7%95%D7%AA-%D7%90%D7%97%D7%93-%D7%9C%D7%94%D7%A0%D7%92%D7%A9%D7%94-%D7%A2%D7%95%D7%AA%D7%A7.pdf#page=170',
    'https://en.wikipedia.org/wiki/Suez_Crisis',
    'https://international-review.icrc.org/sites/default/files/S0020860400084837a.pdf#page=16',
    'https://www.nam.ac.uk/explore/suez-crisis',
  ],
  note: 'Israeli advance in Sinai and Gaza through the November ceasefire. The separate British and French landings at Port Said and Port Fuad and the subsequent withdrawal are outside this front.',
  places: `
# Israeli deployment and Egyptian positions along the canal.
Ashkelon | @31.668,34.574 | <..>
Beersheba | @31.252,34.791 | <..>
Nirim | @31.335,34.395 | <..>
Nitzana | @30.887,34.421 | <..>
Mitzpe Ramon | @30.61,34.802 | <..>
Eilat | @29.557,34.952 | <..>
Port Said | @31.26,32.301 | n
Qantara | @30.855,32.31 | -
Ismailia | @30.596,32.272 | -
Suez | @29.967,32.55 | -

# The airborne landing was east of the pass. The road column linked
# with the paratroopers overnight on 30–31 October.
~Mitla eastern approach | @30.018,32.976 | 1956-10-29..>
Kuntilla | @30.003,34.683 | 1956-10-29..>
Thamad | @29.673,34.305 | 1956-10-30..>
Nakhl | @29.909,33.746 | 1956-10-30..>
Ras al-Naqb | @29.603,34.86 | 1956-10-30..>
Quseima | @30.673,34.371 | 1956-10-30..>
Abu Ageila junction | @30.84,34.256 | 1956-10-31..>
Jebel Libni junction | @30.789,33.755 | 1956-10-31..>

# The armoured columns stopped approximately ten miles short of the canal.
# Hold the canal towns separately from the eastern approaches.
~Ismailia road stop | @30.596,32.466 | 1956-11-02..>
~Qantara road stop | @30.854,32.492 | 1956-11-03..>
Rafah | @31.287,34.251 | 1956-11-01..>
Al-Arish | @31.132,33.799 | 1956-11-02..>
Gaza City | @31.504,34.466 | 1956-11-02..>
Khan Yunis | @31.346,34.306 | 1956-11-03..>
El Tor airfield | @28.209,33.645 | 1956-11-02..>
Sharm el-Sheikh | @27.861,34.301 | 1956-11-05..>
`,
};
