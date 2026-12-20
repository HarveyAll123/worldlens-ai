import { MISSOURI } from './acw-missouri';
import { MISSISSIPPI } from './acw-mississippi';
import type { TheatreSource } from './types';

/**
 * The American Civil War, 12 April 1861 – 2 June 1865. Side A is the Confederacy: a period is
 * the time a town was in Confederate hands. For frequently contested towns only the main
 * periods are shown. Some towns count as Confederate from the start even where their state
 * seceded a few weeks later.
 */
export const AMERICAN_CIVIL_WAR: TheatreSource = {
  id: 'american-civil-war',
  name: 'American Civil War: Confederate-held territory',
  war: 'American Civil War',
  conflictId: 'conflict-american-civil-war',
  sideA: 'Confederate States',
  sideB: 'United States (the Union)',
  start: '1861-04-12',
  end: '1865-06-02',
  horizonDays: 45,
  maxEdgeKm: 900,
  colorA: 'confederacy',
  colorB: 'usa',
  politiesA: '^confederate states',
  politiesB: '^united states',
  sources: [
    'https://ehistory.osu.edu/books/official-records/061/0647',
    'https://www.utrgv.edu/civilwar-trail/civil-war-trail/webb-county/zacate-creek/index.htm',
    'https://texashistory.unt.edu/ark%3A/67531/metapth152618/m1/666/',
    'https://en.wikipedia.org/wiki/Battle_of_Cherokee_Station',
    'https://www.hmdb.org/m.asp?m=144902',
    'https://www.nps.gov/civilwar/alabama.htm',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=ms013',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=mo005',
    'https://npgallery.nps.gov/GetAsset/f322b856-54e5-4170-80ef-4e540b747ada/#page=51',
    ...MISSOURI.sources,
    ...MISSISSIPPI.sources,
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=KY007',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=GA023',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=al004',
    'https://www.nps.gov/civilwar/search-battle-units-detail.htm?battleUnitCode=UIN0009RC',
    'https://www.hmdb.org/m.asp?m=68651',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=PA001',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=va124',
    'https://www.clarksvilletn.gov/461/Historical-Properties',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=va091',
    'https://www.nps.gov/civilwar/maryland.htm',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=GA023',
    'https://www.hmdb.org/m.asp?m=255211',
    'https://encyclopediaofalabama.org/article/battle-of-decatur/',
    'https://irma.nps.gov/DataStore/FileSource/Get/2185896?filename=CEBE_Bowman-Hite+Farm_CLI+Update+Park+Report_2025.pdf#page=65',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=va120',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=va121',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=ar004',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=AR001',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=tn017',
    'https://npgallery.nps.gov/GetAsset/3de6d99b-c9f4-435a-81f0-c816cdda2375#page=6',
    'https://www.nps.gov/common/uploads/teachers/lessonplans/Summary-of-the-Battle-of-Okolona.pdf#page=1',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=VA122',
    'https://planning.nps.gov/showFile.cfm?projectID=50989&sfid=182638#page=3',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=ga028',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=nc010',
    'https://www.nps.gov/articles/000/second-battle-of-kernstown.htm',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=va102',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=VA026',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=VA027',
    'https://www.nps.gov/pete/learn/historyculture/battles.htm',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=VA017',
    'https://www.nps.gov/places/fort-stevens.htm',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=nc012',
    'https://www.nps.gov/pete/learn/historyculture/railroads-in-the-siege.htm',
    'https://encyclopediavirginia.org/entries/savages-station-battle-of/',
    'https://irma.nps.gov/DataStore/FileSource/Get/2198703?filename=NPS_2009_CivilWarCityPoint%3D1864-1865-PeriodofSignificanceLandscapeDocumentation.pdf#page=14',
    'https://npgallery.nps.gov/GetAsset/d12d549d-d1ac-417f-a0fe-4dd2003c517c#page=31',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=GA011',
    'https://www.nps.gov/vick/learn/historyculture/jackson.htm',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=ms007',
    'https://encyclopediaofarkansas.net/entries/camden-expedition-timeline-20744/',
    'https://encyclopediaofarkansas.net/entries/Engagement-at-Jenkins-Ferry-1136/',
    'https://www.americanhistorycentral.com/entries/battle-of-jackson/',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=TN023',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=ga010',
    'https://www.nps.gov/gett/learn/historyculture/civil-war-timeline.htm',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=va047',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=VA013',
    'https://home.nps.gov/rich/learn/historyculture/bdcbulletin.htm',
    'https://www.nps.gov/civilwar/search-battle-units-detail.htm?battleUnitCode=UMI0016RI',
    'https://www.nps.gov/articles/000/raid-on-lexington-virginia-military-institute.htm',
    'https://www.nps.gov/civilwar/search-battle-units-detail.htm?battleUnitCode=UOH0008RC',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=MO027',
    'https://history.ky.gov/markers/battle-of-munfordville',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=ky008',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=VA111',
    'https://www.nps.gov/articles/000/jackson1862-valley-campaign.htm',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=LA019',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=MO021',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=mo026',
    'https://en.wikipedia.org/wiki/American_Civil_War',
    'https://www.nps.gov/civilwar/florida.htm',
    'https://files.floridados.gov/media/711350/civil-war-heritage-trail.pdf#page=65',
    'https://www.swflroads.com/project-files/117/red_CRAS%20-%20Redacted.pdf#page=38',
    'https://thegagenweb.com/gapolk/firstfamilies/mcculloughwm.html',
    'https://www.tampa.gov/city-clerk/info/previous-mayors/no-municipal-form-of-government',
    'https://www.hmdb.org/m.asp?m=197413',
    'https://www.tshaonline.org/handbook/entries/rio-grande-campaign',
    'https://www.tshaonline.org/handbook/entries/palmito-ranch-battle-of',
    'https://irma.nps.gov/DataStore/FileSource/Get/2198449?filename=Padre_Island_NS__Historic_Resource_Study.pdf#page=34',
    'https://npgallery.nps.gov/GetAsset/dbaa0e66-57d3-4d5d-8759-9d058542d8b5#page=22',
    'https://www.utrgv.edu/civilwar-trail/civil-war-trail/colored-troops/index.htm',
    'https://en.wikipedia.org/wiki/Western_Theater_of_the_American_Civil_War',
    'https://en.wikipedia.org/wiki/Vicksburg_campaign',
    'https://www.nps.gov/vick/learn/historyculture/vicksburgsiege.htm',
    'https://npgallery.nps.gov/pdfhost/docs/NRHP/Text/66000100.pdf#page=5',
    'https://en.wikipedia.org/wiki/Atlanta_campaign',
    'https://en.wikipedia.org/wiki/Sherman%27s_March_to_the_Sea',
    'https://en.wikipedia.org/wiki/Appomattox_campaign',
    'https://www.nps.gov/articles/confederate-occupation-of-fort-sumter.htm',
    'https://www.nps.gov/civilwar/southcarolina.htm',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=nc001',
    'https://www.army.mil/article/15536/jointness_in_a_disjointed_age',
    'https://npgallery.nps.gov/GetAsset/387d788b-5eea-46b5-a646-24ff7531cc47#page=35',
    'https://www.nps.gov/civilwar/louisiana.htm',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=la001',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=tn003',
    'https://irma.nps.gov/DataStore/FileSource/Get/2186765?filename=Dillahunty1955_Shiloh.pdf#page=10',
    'https://home.nps.gov/vick/learn/historyculture/bruincross.htm',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=NM001',
    'https://www.nps.gov/articles/000/new-mexico-fort-craig.htm',
    'https://en.wikipedia.org/wiki/Fort_Yuma',
    'https://www.nps.gov/hafe/learn/historyculture/hf-civil-war.htm',
    'https://encyclopediavirginia.org/entries/harpers-ferry-during-the-civil-war/',
    'https://www.nps.gov/peco/learn/historyculture/battle-of-glorieta-pass.htm',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=pa002',
    'https://www.georgiaencyclopedia.org/articles/counties-cities-neighborhoods/marietta/',
    'https://www.hmdb.org/m.asp?m=13996',
    'https://irp.cdn-website.com/2c253136/files/uploaded/Battle-of-Franklin.pdf',
    'https://www.tcwpa.org/wp-content/uploads/2022/09/West-Harpeth-River.docx.pdf',
    'https://www.hmdb.org/m.asp?m=135826',
    'https://www.academia.edu/122438640/The_Boonville_Campaign_Nathaniel_Lyons_First_Campaign_and_the_Securing_of_a_Union_Missouri_AMERICAN_PUBLIC_UNIVERSITY_SYSTEM',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=mo001',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=MO006',
    'https://www.nps.gov/civilwar/search-battle-units-detail.htm?battleUnitCode=UMO0001RC',
    'https://library.heritagesouth.us/dl?files=or-series1-vol41-part4.pdf&path=%2Fpdf%2Fofficial-records-armies#page=164',
    'https://www.battleofpilotknob.org/uploads/8/2/4/6/82468692/itinerary_of_prices_raid.pdf#page=11',
    'https://www.armyupress.army.mil/Portals/7/educational-services/staff-rides/StaffRideHB_AtlasofPricesMissouriExpeditionof1864.pdf',
    'https://en.wikipedia.org/wiki/Battle_of_Glasgow,_Missouri',
    'https://en.wikipedia.org/wiki/First_Battle_of_Independence',
    'https://www.tradoc.army.mil/wp-content/uploads/2021/09/sallee-article.pdf#page=17',
    'https://irma.nps.gov/DataStore/FileSource/Get/2186762?filename=2003_SpecialResourceStudy.pdf#page=40',
    'https://www.victorious.org/thomaswbrown/History-51st-Indiana-full.pdf#page=63',
    'https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=ms001',
    'https://npgallery.nps.gov/GetAsset/a78d482e-1014-4d98-b578-259af6012f69#page=10',
    'https://npgallery.nps.gov/NRHP/GetAsset/NHLS/05000461_text#page=29',
    'https://tile.loc.gov/storage-services/public/gdcmassbookdig/storyofmarchesba00gros/storyofmarchesba00gros.pdf#page=114',
    'https://tennesseeencyclopedia.net/entries/battles-at-columbia/',
    'https://library.heritagesouth.us/dl?files=or-series1-vol45-part1.pdf&path=%2Fpdf%2Fofficial-records-armies#page=91',
    'https://www.springhilltn.org/DocumentCenter/View/14210/Resolution-17-09-intent-to-accept-conveyance-of-Rippavilla-Plantation#page=11',
    'https://www.kidscentraltn.net/content/dam/tn/environment/archaeology/documents/research-series/arch_rs14_civil-war-survey.pdf#page=34',
    'https://library.heritagesouth.us/dl?files=or-series1-vol23-part1.pdf&path=%2Fpdf%2Fofficial-records-armies#page=136',
    'https://www.tcwpa.org/wp-content/uploads/2022/11/Shelbyville.docx.pdf#page=5',
  ],
  places: `
${MISSOURI.places}
${MISSISSIPPI.places}
# --- Virginia
# The cavalry screen of Lee's retreat moved beyond the capitulation of Richmond.
~Namozine Church rear guard | @37.249,-77.726 | <..1865-04-04
~Union pursuit along Namozine Road | @37.233,-77.703 | <..1865-04-03
~Amelia Court House | @37.342,-77.98 | <..1865-04-06
~Amelia Springs | @37.334,-78.079 | <..1865-04-06
~Jetersville rail block | @37.294,-78.08 | <..1865-04-04
# Custer's short incursion into the winter camp on the Rivanna.
~Rio Hill camp | @38.087,-78.47 | <..1865-03-03
~Custer north of Charlottesville | @38.098,-78.472 | <..1864-02-29, 1864-03-01..1865-03-03
# Stuart's men rode through Westminster and Hanover. Town garrisons are distinct.
~Westminster crossroads | @39.573,-76.99 | 1863-06-29..1863-06-30
~Hanover southern road | @39.787,-76.985 | 1863-06-30..1863-07-01
~Hanover centre | @39.8,-76.984 | -
Richmond | @37.54,-77.44 | <..1865-04-03
Petersburg | @37.23,-77.4 | <..1865-04-03
# The Union approaches during the Peninsula Campaign ended with the retreat to the James.
~Hanover Court House expedition | @37.765,-77.369 | <..1862-05-27, 1862-05-28..1865-04-03
~Seven Pines | @37.52,-77.303 | <..1862-05-31, 1862-06-29..1865-04-03
~Beaver Dam Creek | @37.614,-77.353 | <..1862-06-26, 1862-06-27..1865-04-03
~Malvern Hill | @37.414,-77.251 | <..1862-07-01, 1862-07-02..1865-04-03
# The Army of the James landed on 5 May. Grant's siege line then extended west in stages.
~Bermuda Hundred | @37.334,-77.276 | <..1864-05-05
City Point | @37.313,-77.277 | <..1864-05-05
~Petersburg eastern works | @37.233,-77.356 | <..1864-06-15
~Jerusalem Plank Road Federal works | @37.191,-77.397 | <..1864-06-22
~Globe Tavern | @37.166,-77.428 | <..1864-08-18
~Peebles Farm | @37.164,-77.477 | <..1864-09-30
~Hatcher's Run | @37.13,-77.5 | <..1865-02-07
# Early's July raid reached Washington's outer defenses without taking the capital.
~Monocacy west bank | @39.38,-77.4 | 1864-07-09..1864-07-10
~Early outside Fort Stevens | @38.977,-77.029 | 1864-07-11..1864-07-13
Alexandria | @38.8,-77.05 | <..1861-05-24
# The town below Maryland Heights. The Union garrison held the heights in July 1864.
Harpers Ferry | @39.32,-77.73 | 1861-04-18..1861-06-14, 1862-09-15..1862-09-18, 1863-07-01..1863-07-09, 1864-07-04..1864-07-08
Gettysburg | @39.83,-77.23 | 1863-07-01..1863-07-04
Charleston, West Virginia | @38.35,-81.63 | <..1861-07-25, 1862-09-13..1862-10-29
Manassas | @38.75,-77.47 | <..1862-03-10
~Jackson at the unfinished railroad | @38.815,-77.558 | <..1862-03-10, 1862-08-28..1862-08-31
~Jackson near Chantilly | @38.864,-77.37 | 1862-09-01..1862-09-02
Yorktown | @37.24,-76.51 | <..1862-05-04
Norfolk | @36.85,-76.29 | <..1862-05-10
Fredericksburg | @38.3,-77.46 | <..1864-05-10
Winchester | @39.19,-78.16 | <..1864-09-19
# The Federal line on the hills south of Winchester preceded the July retreat.
~Pritchard's Hill | @39.143,-78.192 | <..1864-07-23, 1864-07-25..1864-09-19
~Fisher's Hill | @38.982,-78.375 | <..1864-09-22, 1864-10-12..1864-10-20
~Tom's Brook | @38.947,-78.44 | <..1864-09-23, 1864-10-09..1864-10-10, 1864-10-12..1864-10-20
~Milroy at McDowell | @38.334,-79.49 | <..1862-05-08, 1862-05-09..1865-03-02
Harrisonburg | @38.45,-78.87 | <..1862-06-06, 1862-06-10..1864-06-04, 1864-06-11..1864-09-25, 1864-10-06..1865-03-01
Staunton | @38.15,-79.07 | <..1864-06-06, 1864-06-10..1865-03-02
Charlottesville | @38.03,-78.48 | <..1865-03-03
Lynchburg | @37.41,-79.14 | <..1865-04-12
~Hunter near Lynchburg | @37.36,-79.22 | <..1864-06-17, 1864-06-19..1865-04-12
Danville | @36.59,-79.4 | <..1865-04-27
# --- The Carolinas
Roanoke Island | @35.9,-75.67 | <..1862-02-08
Fort Hatteras | @35.1864,-75.7645 | <..1861-08-29
Fort Fisher | @33.9715,-77.918 | <..1865-01-15
New Bern | @35.11,-77.04 | <..1862-03-14
~Hill at Deep Gully | @35.076,-77.191 | <..1862-03-14, 1863-03-13..1863-03-15
Wilmington | @34.23,-77.94 | <..1865-02-22
Fayetteville, North Carolina | @35.05,-78.88 | <..1865-03-11
Goldsboro | @35.38,-77.99 | <..1865-03-21
Raleigh | @35.78,-78.64 | <..1865-04-13
Asheville | @35.6,-82.55 | <..1865-04-26
Charlotte | @35.23,-80.84 | <..1865-05-07
Port Royal | @32.43,-80.67 | <..1861-11-07
Columbia | @34.0,-81.03 | <..1865-02-17
Charleston | @32.78,-79.93 | <..1865-02-18
Fort Sumter | @32.7524,-79.875 | 1861-04-14..1865-02-17
# Federal troops landed and took the southern batteries before the assaults on Fort Wagner.
Morris Island (south) | @32.695,-79.884 | <..1863-07-10
Greenville | @34.85,-82.4 | <..1865-05-02
# --- Georgia and Florida
Dalton | @34.77,-84.97 | <..1864-05-13
# Sherman abandoned these positions to return to the railroad at Allatoona Pass.
~Dallas Federal works | @33.924,-84.84 | <..1864-05-26, 1864-06-05..1864-07-03
~New Hope Church Federal line | @33.954,-84.796 | <..1864-05-25, 1864-06-05..1864-07-03
Marietta | @33.95,-84.55 | <..1864-07-03
Decatur, Georgia | @33.775,-84.296 | <..1864-07-19
Atlanta | @33.75,-84.39 | <..1864-09-02
Milledgeville | @33.08,-83.23 | <..1864-11-23
Savannah | @32.08,-81.09 | <..1864-12-21
Fort McAllister | @31.891,-81.198 | <..1864-12-13
Columbus, Georgia | @32.46,-84.99 | <..1865-04-16
Macon | @32.84,-83.63 | <..1865-04-20
Augusta | @33.47,-81.97 | <..1865-05-03
Saint Augustine | @29.9,-81.31 | <..1862-03-11
Pensacola | @30.42,-87.22 | <..1862-05-10
Fort Pickens | @30.327,-87.291 | -
Jacksonville | @30.33,-81.66 | <..1864-02-07
# The 1864 raid lasted a day. Use the Cow Cavalry surrender for the end
# of regional Confederate control. Tampa's occupation is dated only to May.
Tampa | @27.95,-82.46 | <..1864-05-06, 1864-05-07..1865-05-10
Fort Meade | @27.75,-81.8 | <..1865-05-10
# The Union garrison was gone by 14 March. The fort was abandoned.
~Fort Myers | @26.64,-81.87 | <..1864-01-07, 1865-03-14..1865-05-10
Tallahassee | @30.44,-84.28 | <..1865-05-10
Key West | @24.56,-81.78 | -
# --- Alabama and Mississippi
Huntsville | @34.73,-86.59 | <..1862-04-11
Selma | @32.41,-87.02 | <..1865-04-02
Tuscaloosa | @33.21,-87.57 | <..1865-04-04
Montgomery | @32.38,-86.31 | <..1865-04-12
Mobile | @30.69,-88.04 | <..1865-04-12
# The Union held Corinth through the October 1862 assault, then withdrew in January 1864.
# The second period ends with Taylor's surrender of the remaining Mississippi forces.
Corinth | @34.93,-88.52 | <..1862-05-30, 1864-01-24..1865-05-04
# The 51st Indiana reached Iuka on 6 June. Price returned in September and left overnight.
Iuka | @34.811,-88.19 | <..1862-06-06, 1862-09-14..1862-09-20
Port Gibson | @31.96,-90.983 | <..1863-05-02
Grand Gulf | @32.028,-91.055 | <..1863-05-03
# Grant secured the Mississippi landing before turning inland to Port Gibson.
Bruinsburg | @31.956,-91.151 | <..1863-04-30
Vicksburg | @32.35,-90.88 | <..1863-07-04
# Grant reached the eastern approaches on 18 May. The city held out until 4 July.
~Vicksburg approaches | @32.36,-90.82 | <..1863-05-18
Natchez | @31.56,-91.4 | <..1863-07-13
# Grant turned west after the first attack. Sherman's men left Jackson on 16 May.
~Raymond | @32.26,-90.42 | <..1863-05-12
Jackson, Mississippi | @32.3,-90.18 | <..1863-05-14, 1863-05-16..1863-07-17
Meridian | @32.36,-88.7 | <..1864-02-14, 1864-02-20..1865-05-04
# Confederate camp in the upper Licking valley, surprised shortly after midnight.
~Half Mountain bivouac | @37.745,-83.081 | 1864-04-13..1864-04-14
~Gallup's pursuit from Salyersville | @37.755,-83.079 | -
# --- Tennessee and Kentucky
# The October expedition along the Memphis and Charleston Railroad.
~Union column at Cherokee Station | @34.758,-87.978 | <..1863-10-21, 1863-10-22..1865-05-04
~Barton rail approach | @34.744,-87.91 | <..1863-10-27, 1863-10-29..1865-05-04
# The advance through Munford followed the fighting near Talladega.
~Munford Station during Croxton's raid | @33.532,-85.956 | <..1865-04-23
~Munford defenders | @33.537,-85.961 | <..1865-04-24
# Forrest struck Smith's withdrawing column near Okolona.
~Smith's column at Okolona | @34.004,-88.751 | <..1864-02-22, 1864-02-23..1865-05-04
~Okolona southern approach | @33.986,-88.75 | <..1865-05-04
# The two Richmonds are separate military positions.
~Big Hill road to Richmond | @37.58,-84.21 | 1862-08-29..1862-10-08
~Richmond, Kentucky | @37.748,-84.295 | 1862-08-30..1862-10-08
~Approach north of Richmond | @37.765,-84.298 | 1862-08-31..1862-10-08
# Occupations of Clarksville and the federal return from Fort Donelson.
~Clarksville, Tennessee | @36.528,-87.36 | <..1862-02-19, 1862-08-18..1862-09-07
~Riggins Hill defenders | @36.55,-87.43 | <..1862-02-19, 1862-08-18..1862-09-08
# The failed Confederate attacks on the railroad cut and the Decatur garrison.
~Allatoona Pass forts | @34.116,-84.714 | <..1864-06-01
~French at the Allatoona cut | @34.117,-84.72 | <..1864-06-01, 1864-10-05..1864-10-06
~Decatur river works | @34.611,-86.988 | <..1862-04-11
~Hood south of Decatur | @34.587,-86.991 | <..1862-04-11, 1864-10-26..1864-10-29
# Hood's rear guard faced the pursuit from Pulaski on Christmas Day.
~Pulaski road | @35.20,-87.05 | <..1862-04-11, 1864-11-22..1864-12-25
~Anthony's Hill rear guard | @35.14,-87.11 | <..1862-04-11, 1864-11-22..1864-12-26
Fort Donelson | @36.49,-87.84 | <..1862-02-16
# Federal camp on the Tennessee, before the Confederate attack at Shiloh.
Pittsburg Landing | @35.153,-88.321 | <..1862-03-18
Nashville | @36.16,-86.78 | <..1862-02-25
# McCook reached the Duck River in March 1862. Nelson's column crossed on 29 March.
# The town south of the river fell to Hood on 28 November, ahead of the north-bank withdrawal.
Columbia, Tennessee | @35.615,-87.035 | <..1862-03-29, 1864-11-28..1864-12-22
# Van Dorn established headquarters on 25 February, withdrew on 11 March and was back
# by his 3 April report. Martin withdrew during the 27 June fighting at Shelbyville.
# In 1864 Schofield still held the road on 29 November. Wilson returned on 18 December.
Spring Hill | @35.752,-86.93 | <..1862-03-18, 1863-02-25..1863-03-11, 1863-04-03..1863-06-27, 1864-11-30..1864-12-18
Franklin, Tennessee | @35.925,-86.87 | <..1862-03-16, 1864-12-01..1864-12-17
# Hood's position on 30 November. The Union withdrew from the town overnight.
Winstead Hill | @35.889,-86.879 | <..1862-03-16, 1864-11-30..1864-12-17
Memphis | @35.15,-90.05 | <..1862-06-06
Jackson, Tennessee | @35.61,-88.81 | <..1862-06-07
Murfreesboro | @35.85,-86.39 | <..1863-01-05
~Hoover's Gap | @35.609,-86.249 | <..1863-06-24
Knoxville | @35.96,-83.92 | <..1863-09-02
# Longstreet besieged the town but never took Burnside's fortifications.
~Campbell's Station | @35.88,-84.16 | <..1863-09-02, 1863-11-16..1863-12-05
~Confederate line outside Fort Sanders | @35.96,-83.95 | <..1863-09-02, 1863-11-19..1863-12-05
Chattanooga | @35.05,-85.31 | <..1863-09-09
Cumberland Gap | @36.6,-83.67 | 1861-09-14..1862-06-18, 1862-09-17..1863-09-09
Columbus, Kentucky | @36.76,-89.1 | 1861-09-04..1862-03-02
Bowling Green | @36.99,-86.44 | 1861-09-18..1862-02-14
Lexington, Kentucky | @38.04,-84.5 | 1862-09-02..1862-10-08
Frankfort | @38.2,-84.87 | 1862-09-03..1862-10-04
Louisville | @38.25,-85.76 | -
Paducah | @37.08,-88.6 | -
# --- West of the Mississippi
New Orleans | @29.95,-90.07 | <..1862-05-01
Forts Jackson and St. Philip | @29.3575,-89.46 | <..1862-04-28
Baton Rouge | @30.45,-91.19 | <..1862-05-09, 1862-08-21..1862-12-17
Port Hudson | @30.69,-91.27 | <..1863-07-09
Alexandria, Louisiana | @31.31,-92.45 | <..1864-03-16, 1864-05-13..>
Shreveport | @32.52,-93.75 | <..>
Pleasant Hill, Louisiana | @31.82,-93.51 | <..1864-04-07, 1864-04-10..>
Munfordville | @37.27,-85.89 | 1862-09-17..1862-09-20
~Woodsonville | @37.256,-85.884 | 1862-09-14..1862-09-20
Helena | @34.53,-90.59 | <..1862-07-12
Fayetteville, Arkansas | @36.06,-94.16 | <..1862-12-08
~Curtis at Little Sugar Creek | @36.432,-94.052 | <..1862-03-06, 1862-03-09..1862-12-08
~Blunt at Cane Hill | @35.909,-94.396 | <..1862-11-28
Fort Smith | @35.39,-94.4 | <..1863-09-01
Little Rock | @34.75,-92.29 | <..1863-09-10
Pine Bluff | @34.23,-92.0 | <..1863-09-14
# Steele's expedition. The Federals left Camden during the night of 26 April.
~Elkins' Ferry crossing | @33.905,-93.33 | <..1864-04-03, 1864-04-05..>
Camden, Arkansas | @33.58,-92.83 | <..1864-04-15, 1864-04-27..>
Tahlequah | @35.92,-94.97 | 1861-10-07..1863-07-17
New Madrid | @36.59,-89.53 | 1861-07-28..1862-03-14
Springfield, Missouri | @37.21,-93.29 | 1861-08-11..1862-02-13
# Missouri State Guard positions in 1861 and Price's 1864 expedition.
# At Lexington the September siege ended when Mulligan surrendered the Union works.
Boonville | @38.974,-92.744 | 1861-06-13..1861-06-17, 1864-10-09..1864-10-13
Lexington, Missouri | @39.184,-93.879 | 1861-09-20..1861-10-16, 1864-10-19..1864-10-21
Independence | @39.092,-94.416 | 1862-08-11..1862-08-12, 1864-10-21..1864-10-22
# Price's troops moved on quickly. These periods mark only the documented days of occupation.
Pilot Knob | @37.622,-90.64 | 1864-09-28..1864-09-29
~Ironton | @37.6,-90.63 | 1864-09-27..1864-09-29
~Byram's Ford | @39.009,-94.514 | 1864-10-22..1864-10-23
~Brush Creek south | @39.025,-94.59 | 1864-10-23..1864-10-24
Sedalia | @38.706,-93.228 | 1864-10-15..1864-10-16
Glasgow, Missouri | @39.227,-92.846 | 1864-10-15..1864-10-16
Trading Post, Kansas | @38.264,-94.67 | 1864-10-24..1864-10-25
Galveston | @29.3,-94.8 | <..1862-10-09, 1863-01-01..>
# The Texas cavalry defended Laredo. The Union raid reached Zacate Creek.
~San Agustín Plaza, Laredo | @27.504,-99.506 | <..1865-05-30
~Zacate Creek, Laredo | @27.505,-99.495 | <..1864-03-19, 1864-03-20..1865-05-30
Brownsville | @25.9,-97.5 | <..1863-11-06, 1864-07-30..1865-05-30
# The Federals retained a coastal base here after leaving Brownsville in 1864.
Brazos Santiago | @26.055,-97.158 | <..1863-11-02
# Carry island control to the southern approach to the Boca Chica crossing.
~Brazos Island south | @26.015,-97.156 | <..1863-11-02
Houston | @29.76,-95.37 | <..>
Austin | @30.27,-97.74 | <..>
San Antonio | @29.42,-98.49 | <..>
Dallas | @32.78,-96.8 | <..>
El Paso | @31.76,-106.49 | <..1862-08-20
Mesilla | @32.27,-106.8 | 1861-07-25..1862-08-07
Tucson | @32.22,-110.97 | 1862-02-28..1862-05-20
Albuquerque | @35.08,-106.65 | 1862-03-02..1862-04-12
Santa Fe | @35.69,-105.94 | 1862-03-10..1862-04-08
# --- Never Confederate
Fort Union | @35.907,-105.012 | -
Fort Craig | @33.6403,-107.0128 | -
Fort Yuma | @32.733,-114.615 | -
Kozlowski's Ranch | @35.539,-105.683 | -
Washington | @38.9,-77.04 | -
Baltimore | @39.29,-76.61 | -
Fort Monroe | @37.0,-76.31 | -
Wheeling | @40.06,-80.72 | -
Harrisburg | @40.26,-76.88 | -
Philadelphia | @39.95,-75.17 | -
Cincinnati | @39.1,-84.51 | -
Cairo, Illinois | @37.0,-89.18 | -
Saint Louis | @38.63,-90.2 | -
Jefferson City | @38.58,-92.17 | -
Kansas City | @39.1,-94.58 | -
`,
};
