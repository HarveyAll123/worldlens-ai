import type { TheatreSource } from './types';

/** The last week around the capital. The outer vertices constrain the siege
 * perimeter. They do not date individual villages or assign all Cambodia. */
export const PHNOM_PENH: TheatreSource = {
  id: 'phnom-penh-1975',
  name: 'Cambodia, the fall of Phnom Penh',
  war: 'Cambodian Civil War',
  conflictId: 'conflict-cambodian-civil-war',
  start: '1975-04-11',
  end: '1975-04-17',
  sideA: 'Khmer Rouge',
  sideB: 'Khmer Republic',
  colorA: 'communists',
  colorB: 'khmer-republic',
  politiesA: '^$',
  politiesB: '^(cambodia|khmer republic)$',
  horizonDays: 1,
  maxEdgeKm: 18,
  sources: [
    'https://media.defense.gov/2011/Mar/23/2001330102/-1/-1/0/AFD-110323-032.pdf#page=149',
    'https://www.fordlibrarymuseum.gov/sites/default/files/pdf_documents/library/document/0067/1564065.pdf#page=27',
    'https://hrlibrary.law.umn.edu/cambodia-1999.html',
    'https://en.wikipedia.org/wiki/Fall_of_Phnom_Penh',
  ],
  note: 'The final perimeter is approximate. Government lines broke to the north and northwest on 11 April. The airport fell on 16 April and the city on 17 April. The map does not reconstruct earlier fighting across the countryside.',
  places: `
# Attacking approaches outside the shrinking perimeter. The river south
# of the city was closed to supplies before the US evacuation.
~Northern approach | @11.687,104.893 | <..>
~Northwest approach | @11.657,104.793 | <..>
~Western approach | @11.565,104.739 | <..>
~Southwest approach | @11.459,104.792 | <..>
~Southern approach | @11.416,104.936 | <..>
~Lower Mekong | @11.486,105.033 | <..>
~East of the Mekong | @11.584,105.023 | <..>
~Northeast approach | @11.669,104.978 | <..>
~Pochentong airport | @11.547,104.844 | 1975-04-16..>
Phnom Penh | @11.5696,104.921 | 1975-04-17..>
~Southern city | @11.535,104.928 | 1975-04-17..>
~Northern city | @11.587,104.91 | 1975-04-17..>
# The last urban strongpoints are inside the perimeter. The airfield and its
# northern runway approach are distinct from the government district.
~Airfield north apron | @11.555,104.85 | 1975-04-16..>
~Western runway | @11.545,104.831 | 1975-04-16..>
~Government district | @11.559,104.932 | 1975-04-17..>
~Wat Phnom | @11.577,104.923 | 1975-04-17..>
~Central railway station | @11.572,104.916 | 1975-04-17..>
~US embassy sector | @11.55,104.929 | 1975-04-17..>
~Western city | @11.565,104.898 | 1975-04-17..>
~North of the Bassac crossing | @11.535,104.938 | 1975-04-17..>
`,
};
