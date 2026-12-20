import type { TheatreSource } from './types';

/** Start after the eastern revolt reached Benghazi. In March, both sides
 * moved repeatedly along the same coastal road. The temporary occupations
 * matter even when they only survived one night. */
export const LIBYA_2011: TheatreSource = {
  id: 'libya-2011',
  name: 'Libyan uprising and civil war',
  war: 'First Libyan Civil War',
  conflictId: 'conflict-libya-2011',
  sideA: 'Opposition and National Transitional Council forces',
  sideB: 'Gaddafi government forces',
  start: '2011-02-20',
  end: '2011-10-20',
  horizonDays: 4,
  maxEdgeKm: 305,
  colorA: 'libyan-rebels',
  colorB: 'libya',
  politiesA: '^$',
  politiesB: '^libya$',
  note: 'From the fall of the Benghazi garrison to the last fighting in Sirte. Positions follow the coastal towns, western mountains and selected inland towns. Misrata’s defenders retained a foothold throughout the siege. The map cannot distinguish street fighting or brief raids from nearby positions, particularly around Brega.',
  sources: [
    'https://en.wikipedia.org/wiki/Battle_of_Wazzin',
    // The Libyan Revolution, parts 1, 3 and 4, and the UN commission of inquiry.
    'https://www.understandingwar.org/sites/default/files/Libya_Part1_0.pdf#page=7',
    'https://understandingwar.org/wp-content/uploads/2025/04/Libya_Part3_0.pdf#page=13',
    'https://understandingwar.org/wp-content/uploads/2025/04/Libya_Part4.pdf#page=15',
    'https://www.refworld.org/sites/default/files/legacy-pdf/en/2012-3/4ffd19532.pdf#page=48',
    // Daily reports on the Gulf of Sidra advance and retreat.
    'https://www.understandingwar.org/sites/default/files/ProQaddafi_March11.pdf#page=5',
    'https://www.rferl.org/a/libyan_security_forces_city_near_tripoli/2328797.html',
    'https://en.wikipedia.org/wiki/Battle_of_Bin_Jawad',
    'https://www.theguardian.com/world/2011/mar/27/libya-gaddafi-rebel-forces-take-brega',
    'https://en.wikipedia.org/wiki/Battle_of_Ajdabiya',
    // Western mountains, coast and the final campaigns.
    'https://www.hrw.org/news/2011/05/09/libya-end-indiscriminate-attacks-western-mountain-towns',
    'https://www.hrw.org/news/2011/02/27/libya-fewer-police-abuses-zuwara-under-control-anti-government-forces',
    'https://en.wikipedia.org/wiki/Zuwarah',
    'https://en.wikipedia.org/wiki/2011_Libyan_rebel_coastal_offensive',
    'https://en.wikipedia.org/wiki/Nafusa_Mountains_campaign',
    'https://en.wikipedia.org/wiki/%27Ayn_al_Ghazaya',
    'https://www.refworld.org/sites/default/files/legacy-pdf/en/2012-3/4ffd19532.pdf#page=133',
    'https://www.arabnews.com/archive/380773',
    'https://www.legal-tools.org/doc/c4f71a/pdf/#page=39',
    'https://www.aljazeera.com/news/2011/10/25/battle-for-libya-key-moments-2',
    'https://en.wikipedia.org/wiki/Fezzan_campaign',
    'https://www.aljazeera.com/news/2011/10/20/gaddafis-final-bastion-falls-to-ntc',
  ],
  places: `
# Cyrenaica and the oil towns. Brega's short reversals during 13 March
# leave the town in the opposition's hands at the end of that day.
Tobruk | @32.08,23.96 | <..>
Bayda | @32.7664,21.7417 | <..>
Benghazi | @32.1167,20.0667 | 2011-02-20..>
Ajdabiya | @30.75556,20.22528 | <..2011-03-17, 2011-03-26..>
Brega | @30.435,19.6669 | 2011-02-20..2011-03-15, 2011-03-26..2011-03-30, 2011-08-22..>
Ras Lanuf | @30.4789,18.5661 | 2011-03-04..2011-03-11, 2011-03-27..2011-03-30, 2011-08-24..>
Bin Jawad | @30.8008,18.0864 | 2011-03-05..2011-03-06, 2011-03-27..2011-03-29, 2011-08-28..>
Sirte | @31.2053,16.5889 | 2011-10-20..>
# The siege of Misrata and the coastal advance
Misrata | @32.3775,15.092 | 2011-02-23..>
Misrata Airport | @32.325,15.061 | 2011-05-11..>
Tawergha | @31.9847,15.0458 | 2011-08-13..>
Zliten | @32.4667,14.5667 | 2011-08-19..>
# Nafusa Mountains and western approaches to Tripoli
Zintan | @31.93,12.25 | <..>
Nalut | @31.87,10.98 | <..>
# The crossing changed hands on 28 April. Rebel control was confirmed by 4 May.
Wazin | @31.9422,10.6625 | 2011-04-21..2011-04-28, 2011-05-04..>
Ayn al-Ghazaya | @31.90389,10.81056 | 2011-07-29..>
Tiji | @32.0047,11.3314 | 2011-08-15..>
Qasr al-Haj | @32.08,12.0 | 2011-06-02..>
Kikla | @32.07,12.7 | 2011-06-14..>
Bir al-Ghanam | @32.33,12.72 | 2011-08-06..>
Gharyan | @32.1697,13.0167 | 2011-08-15..>
Zawiya | @32.7522,12.7278 | 2011-02-20..2011-03-10, 2011-08-20..>
# The first claim on 18 August preceded continued fighting along the road.
Zuwara | @32.933,12.083 | 2011-02-23..2011-03-14, 2011-08-22..>
Mayah | @32.79,12.9 | 2011-08-21..>
# The central square fell before the government compound and the southern suburbs.
Tripoli | @32.9022,13.1858 | 2011-08-21..>
Bab al-Aziziya | @32.856,13.174 | 2011-08-23..>
# Jufra, Fezzan and the remaining strongholds
Brak Air Base | @27.65278,14.27083 | 2011-09-14..>
Brak | @27.5458,14.2686 | 2011-09-16..>
Adiri | @27.5,13.26667 | 2011-09-17..>
Sabha | @27.04,14.43 | 2011-09-21..>
Sokna | @29.06,15.78 | 2011-09-22..>
Hun | @29.13,15.94 | 2011-09-22..>
Waddan | @29.16,16.14 | 2011-09-22..>
Bani Walid | @31.7667,13.9833 | 2011-10-17..>
Tataouine | @32.929,10.451 | n
Ben Gardane | @33.14,11.22 | n
`,
};
