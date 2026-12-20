import type { TheatreSource } from './types';

/**
 * Two local reconstructions. The Helmand series opens with the British takeover of
 * coalition duties on 1 May 2006. The separate Kunduz group follows the battles inside
 * the city in 2015 and 2016. The edge limit keeps these two groups hundreds of km apart.
 */
export const AFGHANISTAN_INSURGENCY: TheatreSource = {
  id: 'afghanistan-insurgency',
  name: 'Afghanistan, Helmand and the battles for Kunduz',
  war: 'War in Afghanistan',
  conflictId: 'conflict-afghanistan-2001',
  sideA: 'Taliban',
  sideB: 'Afghan government and coalition forces',
  start: '2006-05-01',
  end: '2021-04-30',
  horizonDays: 3,
  maxEdgeKm: 78,
  colorA: 'taliban',
  colorB: 'afghan-government',
  politiesA: '^islamic emirate of afghanistan$',
  politiesB: '^islamic republic of afghanistan$',
  note: 'Local estimates for selected Helmand towns and the fighting inside Kunduz. District centres often held out after nearby villages fell. Marjah is shown under Taliban control by the end of September 2008, as the exact day is unknown. The government retook the centre of Kunduz before fighting ended in western neighbourhoods.',
  sources: [
    // Start of the British deployment and the long-standing Taliban bases.
    'https://publications.parliament.uk/pa/cm201719/cmselect/cmdfence/1568/1568.pdf#page=3',
    'https://understandingwar.org/wp-content/uploads/2025/04/Afghanistan_Report_8_emailopt.pdf#page=11',
    'https://media.defense.gov/2017/Apr/13/2001732244/-1/-1/1/FY2016_LIG_OCO_OFS_Q3_REPORT_JUN20161.PDF#page=18',
    'https://www.tolonews.com/index.php/afghanistan/residents-ask-govt-clear-helmand-taliban',
    // Musa Qala, Nawzad and Sangin. The district offices sometimes moved away from the town.
    'https://www.fak.dk/globalassets/fak/dokumenter/publikationer/-tribal-elders-the-taliban-nato-and-locally-brokered-peace-deals-in-afghanistan-2007-.pdf#page=6',
    'https://www.aljazeera.com/news/2007/12/10/troops-enter-taliban-held-town',
    'https://www.afghanistan-analysts.org/en/reports/war-and-peace/the-second-fall-of-musa-qala-how-the-taleban-are-expanding-territorial-control/',
    'https://www.tolonews.com/node/11166',
    'https://www.afghanistan-analysts.org/en/reports/war-and-peace/helmand-1-a-crisis-a-long-time-coming/',
    'https://www.rferl.org/a/afghnistan-helmand-sangin-taliban/28387214.html',
    // Central Helmand and the lower Helmand River.
    'https://understandingwar.org/wp-content/uploads/2025/04/SecuringHelmandPDF.pdf#page=23',
    'https://www.army.mil/article-amp/35006/marja_operations_move_toward_holding_phase',
    'https://www.tolonews.com/afghanistan/troops-retake-nawa-helmand-battle-rages',
    'https://www.longwarjournal.org/archives/2016/10/taliban-overruns-another-district-in-helmand.php',
    'https://www.longwarjournal.org/archives/2017/07/afghan-forces-liberate-district-in-central-helmand.php',
    'https://www.centcom.mil/MEDIA/PUBLIC-RELEASES/Article/903765/operation-khanjar-restores-government-control-in-khan-neshin/',
    'https://csis-website-prod.s3.amazonaws.com/s3fs-public/legacy_files/files/publication/160307_Cordesman_Military_and_Security_Aspects.pdf#page=48',
    'https://www.voanews.com/a/afghan-forces-retake-helmand-district-from-taliban/3108630.html',
    'https://www.kuna.net.kw/en/News?newsId=2492782',
    'https://www.aa.com.tr/en/politics/afghan-forces-retake-helmand-s-khanshin-district/544768',
    'https://www.tolonews.com/afghanistan/helmands-khanashin-district-falls-taliban',
    // The central square and the last pockets of resistance in Kunduz.
    'https://unama.unmissions.org/sites/default/files/special_report_on_kunduz_province_12_december_2015-english.pdf#page=11',
    'https://unama.unmissions.org/sites/default/files/poc_annual_report_2015_final_14_feb_2016.pdf#page=20',
    'https://www.livemint.com/Politics/PaQR234hFzIFhCO6kXIu8N/Afghan-forces-retake-Kunduz-city-centre-from-Taliban.html?facet=amp',
    'https://www.afghanistan-analysts.org/en/reports/war-and-peace/the-taleban-assault-on-kunduz-city-deja-vu-but-why/',
    'https://www.khaama.com/afghan-forces-clear-kunduz-city-after-9-days-of-clashes-02062/',
  ],
  places: `
# Northern Helmand. The Musa Qala garrison held during the 2006 siege.
# The Taliban took the town from the elders the following February.
Baghran | @33.067,65.092 | <..>
~Baghran valley | @32.908,65.03 | <..>
Musa Qala | @32.464,64.747 | 2007-02-01..2007-12-10, 2015-08-26..2015-08-30, 2016-02-20..>
Nawzad | @32.4,64.467 | 2015-07-29..>
Kajaki Dam | @32.322,65.119 | -
Washir | @32.254,63.856 | -
# Sangin's old centre fell when the Afghan forces moved to a base 2 km to the south.
Sangin bazaar | @32.073,64.834 | 2017-03-23..>
~Sangin southern position | @32.055,64.834 | -

# Central Helmand. September 2008 is only known to the month. Use the month-end
# situation without publishing a capture date for Marjah. Local rule returned on
# 25 February 2010, although clearing operations continued in the surrounding area.
Gereshk | @31.822,64.57 | -
Camp Shorabak | @31.865,64.224 | -
Lashkar Gah | @31.594,64.372 | -
~Marjah | @31.521,64.118 | 2008-09-30..2010-02-25
Nawa | @31.392,64.319 | 2016-08-10..2016-08-11, 2016-10-03..2017-07-17
Garmsir | @31.116,64.195 | -
~Garmsir west bank | @31.078,64.136 | -
~Garmsir east bank | @31.052,64.246 | -
# The castle at Khan Neshin changed hands several times before the July 2016 loss.
Khanashin | @30.549,63.79 | <..2009-07-06, 2015-12-09..2015-12-18, 2016-03-15..2016-03-27, 2016-07-30..>
~Khanashin approaches | @30.694,63.859 | <..2009-07-06, 2015-12-09..2015-12-18, 2016-03-15..2016-03-27, 2016-07-30..>
Dishu | @30.436,63.336 | <..>

# Kunduz. The central square was retaken on 1 October. The wider city was not cleared
# until 13 October. A second assault overran western police positions in October 2016.
Kunduz | @36.728,68.873 | 2015-09-28..2015-10-01
Kunduz airport | @36.665,68.911 | -
~Bala Hissar | @36.743,68.872 | -
~Western Kunduz | @36.741,68.856 | 2015-09-28..2015-10-13, 2016-10-03..2016-10-12
# Approximate limits of the urban fighting. Extending these pockets to the edge
# of the theatre would show the attackers holding ground far beyond the city.
~Kunduz northern limit | @36.79,68.834 | -
~Kunduz western limit | @36.735,68.8 | -
`,
};
