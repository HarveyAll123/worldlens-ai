import type { TheatreSource } from './types';

/** Approximate positions on the US Army maps. The blocking positions were
 * occupied early. The militia sweep of the valley preceded the final searches
 * of the mountain positions, which continued after organised resistance. */
export const AFGHANISTAN_2002: TheatreSource = {
  id: 'afghanistan-anaconda',
  name: 'Shah-i-Kot Valley, Operation Anaconda',
  war: 'War in Afghanistan',
  conflictId: 'conflict-afghanistan-2001',
  sideA: 'Al-Qaeda and Taliban fighters',
  sideB: 'Afghan and coalition forces',
  start: '2002-03-02',
  end: '2002-03-18',
  horizonDays: 2,
  maxEdgeKm: 12,
  colorA: 'taliban',
  colorB: 'afghan-government',
  politiesA: '^$',
  politiesB: '^(transitional )?islamic state of afghanistan$',
  sources: [
    'https://history.army.mil/Portals/143/Images/Publications/Publication%20By%20Title%20Images/O%20titles%20PDF/cmhPub_70-83-1.pdf#page=65',
    'https://www.armyupress.army.mil/Portals/7/educational-services/staff-rides/The-Staff-Ride-2020.pdf#page=89',
    'https://history.army.mil/Portals/143/Images/Publications/Publication%20By%20Title%20Images/P%20Pdf/cmhPub_70-83-1v2.pdf#page=61',
  ],
  note: 'Valley-scale reconstruction of blocking positions and sweeps. The perimeter represents ground still being cleared. Units often bypassed concealed positions.',
  places: `
~Northern approach | @33.453,69.197 | -
# 101st Airborne held the northern valley floor by the close of 3 March.
~Northern valley floor | @33.416,69.199 | <..2002-03-04
~North end of eastern ridge | @33.427,69.223 | -
~Western entry | @33.398,69.145 | -
~Northern end of the Whale | @33.404,69.162 | <..2002-03-13
~Southern end of the Whale | @33.354,69.164 | <..2002-03-13
# Blocking positions and the army's 4 March landing below Takur Ghar.
~Eastern ridge | @33.363,69.239 | -
~Northwest foot of Takur Ghar | @33.352,69.205 | <..2002-03-04
~Southern pass | @33.315,69.201 | -
~Northwest approach | @33.414,69.12 | -
~Western approach | @33.355,69.105 | -
~Southern approach | @33.307,69.155 | -
~Eastern blocking positions | @33.391,69.225 | -
~Southeastern blocking positions | @33.333,69.237 | -
~First landing areas | @33.372,69.204 | -
~Valley floor | @33.367,69.183 | <..2002-03-10
~Sher Khan Khel area | @33.391,69.186 | <..2002-03-12
~Whale ridge | @33.377,69.158 | <..2002-03-13
~Western slopes | @33.35,69.148 | <..2002-03-18
Takur Ghar | @33.343,69.214 | <..2002-03-04
~East of Takur Ghar | @33.35,69.234 | <..2002-03-18
`,
};
