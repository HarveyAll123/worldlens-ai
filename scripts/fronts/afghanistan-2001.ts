import type { TheatreSource } from './types';

/**
 * Fall of the first Taliban government. The side opposing the Taliban includes independent
 * local councils, Afghan militias and their allies. In particular, Kabul's fall did not put
 * the eastern or southern provinces under Northern Alliance administration.
 *
 * The last dated change is the clearing of Tora Bora, an al-Qaeda redoubt. Keep the resulting
 * map through December because OHM's successor administration starts at the 2002 boundary.
 */
export const AFGHANISTAN_2001: TheatreSource = {
  id: 'afghanistan-2001',
  name: 'Fall of the Taliban government',
  war: 'War in Afghanistan',
  conflictId: 'conflict-afghanistan-2001',
  sideA: 'Taliban and al-Qaeda',
  sideB: 'Northern Alliance, local Afghan forces and US-led coalition',
  start: '2001-10-07',
  end: '2001-12-31',
  horizonDays: 4,
  maxEdgeKm: 360,
  colorA: 'taliban',
  colorB: 'afghan-government',
  politiesA: '^islamic emirate of afghanistan$',
  politiesB: '^(transitional )?islamic state of afghanistan$',
  note: 'The shading follows control of major towns and routes. Local uprisings and negotiated withdrawals count as changes of control. Rural control varied, especially in the mountains. Tora Bora marks an al-Qaeda position after the Taliban government fell.',
  sources: [
    // Opening positions, the northern offensive and the revolt at Tarin Kowt.
    'https://www.govinfo.gov/content/pkg/GOVPUB-D214-PURL-gpo20162/pdf/GOVPUB-D214-PURL-gpo20162.pdf#page=58',
    'https://digitallibrary.un.org/record/454026/files/A_56_681_S_2001_1157-EN.pdf#page=8',
    'https://www.armyupress.army.mil/Portals/7/combat-studies-institute/csi-books/DifferentKindofWar.pdf#page=87',
    'https://www.rand.org/content/dam/rand/pubs/research_reports/RR300/RR381/RAND_RR381.pdf#page=89',
    'https://www.airandspaceforces.com/app/uploads/2002/11/1102_Nov2002.pdf#page=38',
    'https://ndupress.ndu.edu/Media/News/Article/915975/annex-b-afghanistan-timeline/',
    'https://www.arabnews.com/archive/216125',
    'https://www.taipeitimes.com/News/front/archives/2001/11/12/0000111158',
    'https://abcnews.com/International/story?id=80420&page=1',
    // Western and eastern withdrawals, including the tribal coalitions in Loya Paktia.
    'https://www.unhcr.org/news/briefing-notes/afghanistan-emergency-0',
    'https://www.unhcr.org/news/aid-arrives-northern-afghanistan-security-makaki-camp-slightly-improved',
    'https://www.dawn.com/news/6893',
    'https://www.washingtonpost.com/archive/politics/2001/11/14/afghan-rebels-seize-control-of-kabul/28fa5545-2436-4ac6-a952-2852cae0ee80/',
    'https://www.washingtonpost.com/archive/politics/2001/11/15/taliban-faces-tribal-uprising/d0d6ed41-a972-44ce-aa70-e1d575144040/',
    'https://www.theguardian.com/world/2001/nov/14/afghanistan.terrorism15',
    'https://www.afghanistan-analysts.org/en/reports/war-and-peace/2001-ten-years-on-3-the-fall-of-loya-paktia-and-why-the-us-preferred-warlords/',
    // The siege of Kunduz, the southern surrender and the Tora Bora cave complex.
    'https://www.washingtonpost.com/archive/politics/2001/11/27/alliance-captures-final-city-in-north/1754ee38-1d3b-4912-a02f-c072b4d1ea34/',
    'https://www.theguardian.com/world/2001/dec/07/afghanistan1',
    'https://www.dawn.com/news/9776/shoora-takes-over-kandahar-fighting-looting-in-some-areas',
    'https://www.foreign.senate.gov/imo/media/doc/Tora_Bora_Report.pdf#page=27',
  ],
  places: `
# Badakhshan and the Panjshir valley remained in United Front hands.
Fayzabad | @37.117,70.58 | -
Ishkashim | @36.713,71.574 | -
Khwaja Bahauddin | @37.354,69.531 | -
Bazarak | @35.312,69.516 | -
Jabal Saraj | @35.119,69.237 | -
# Dostum's enclave south of Mazar.
Dehi | @35.952,67.269 | -
Aq Kupruk | @36.092,66.848 | <..2001-11-06
Sholgara | @36.3,66.86 | <..2001-11-07
Mazar-i-Sharif | @36.7,67.117 | <..2001-11-09
Hairatan | @37.214,67.427 | <..2001-11-10
Sheberghan | @36.667,65.753 | <..2001-11-10
Aybak | @36.264,68.016 | <..2001-11-10
Sar-e Pol | @36.215,65.933 | <..2001-11-10
# The advance west and east from Mazar. Kunduz held out after it was surrounded.
Maymana | @35.92,64.775 | <..2001-11-11
Qala-i-Naw | @34.987,63.129 | <..2001-11-11
Pul-i-Khumri | @35.944,68.714 | <..2001-11-11
Taloqan | @36.735,69.535 | <..2001-11-11
Bamiyan | @34.821,67.827 | <..2001-11-11
# The first troops entered Kunduz on the 25th. The last defenders left on the 26th.
Kunduz | @36.733,68.867 | <..2001-11-26
Herat | @34.35,62.204 | <..2001-11-12
Bagram airfield | @34.947,69.265 | <..2001-11-12
Kabul | @34.526,69.18 | <..2001-11-13
# The border monitors reported the fighting at Zaranj overnight on 12–13 November.
Zaranj | @30.96,61.86 | <..2001-11-13
Farah | @32.374,62.116 | <..2001-11-17
# Eastern and central provincial handovers.
Jalalabad | @34.43,70.45 | <..2001-11-14
Torkham | @34.122,71.084 | <..2001-11-14
Asadabad | @34.875,71.152 | <..2001-11-14
Mehtar Lam | @34.672,70.209 | <..2001-11-14
Gardez | @33.597,69.225 | <..2001-11-14
Khost | @33.339,69.921 | <..2001-11-14
Ghazni | @33.55,68.418 | <..2001-11-14
# The revolt at Tarin Kowt held on 16 November. The southern surrender followed in December.
Tarin Kowt | @32.629,65.874 | <..2001-11-16
Kandahar | @31.617,65.717 | <..2001-12-07
Lashkar Gah | @31.594,64.372 | <..2001-12-07
Qalat | @32.106,66.908 | <..2001-12-07
Spin Boldak | @31.004,66.401 | <..2001-12-07
Tora Bora | @34.117,70.217 | <..2001-12-17
# Extend the provincial shading to the frontier. These are approximate limits of the
# corresponding regions, not additional reports of a capture in a particular village.
~Wakhan | @37.08,73.43 | -
~Wakhjir | @37.3,74.72 | -
~Northern Badakhshan | @38.32,70.78 | -
~Hindu Kush | @36.12,70.86 | -
~Southern Badakhshan | @35.95,71.21 | -
~Panjshir | @35.82,70.05 | -
~Takhar | @37.08,69.415 | <..2001-11-11
~Kunduz northern approaches | @37.1,68.94 | <..2001-11-11
~Kunduz western approaches | @36.9,68.13 | <..2001-11-11
~Faryab | @36.78,64.96 | <..2001-11-11
~Badghis | @35.62,63.2 | <..2001-11-11
~Ghor | @34.35,64.74 | <..2001-11-12
~Herat plain | @34.64,61.18 | <..2001-11-12
~Northern Herat | @35.45,61.34 | <..2001-11-12
~Western Herat | @34.06,60.79 | <..2001-11-12
~Western Farah | @32.8,61.01 | <..2001-11-17
~Western Nimruz | @31.8,61.03 | <..2001-11-13
~Southern Nimruz | @29.9,61.02 | <..2001-11-13
~Kunar valley | @35.3,71.48 | <..2001-11-14
~Paktika | @31.83,69.06 | <..2001-11-14
~Lower Helmand | @29.45,62.5 | <..2001-12-07
~Southern Helmand | @29.65,64.5 | <..2001-12-07
~Registan | @29.91,66.13 | <..2001-12-07
# Limit the al-Qaeda pocket to the mountains south of Jalalabad.
~Spin Ghar west | @34.12,70.02 | <..2001-11-14
~Spin Ghar east | @34.12,70.46 | <..2001-11-14
~Nangarhar foothills | @34.26,70.23 | <..2001-11-14
~Kurram (Pakistan) | @33.89,70.18 | n
~Panj (Tajikistan) | @37.26,69.21 | n
~Panj west (Tajikistan) | @37.14,68.03 | n
`,
};
