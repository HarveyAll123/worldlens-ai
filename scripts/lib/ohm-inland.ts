/**
 * Completed outlines are expressed as dated, closed additions using the
 * same ways on either side. They are stored separately from the upstream
 * rows so that rebuilding can rediscover and verify the missing face.
 */
import type { PolityRow } from './ohm-patches';
import type { InlandHole } from './ohm-holes';
import { earlyHolder } from './ohm-holes-early';

export function resolveInland(h: InlandHole): PolityRow[] {
  const { lon, lat, start, end, bbox, neighbors } = h;
  const ways = [...h.ways].sort((a, b) => a - b).map((id, i, ids) => (i ? id - ids[i - 1]! : id));
  const at = (x: number, y: number) => Math.abs(lon - x) < 0.01 && Math.abs(lat - y) < 0.01;
  const adjoining = (name: string) => neighbors.includes(name);
  const add = (name: string, from = start, to = end): PolityRow[] => {
    const a = from > start ? from : start;
    const b = to < end ? to : end;
    return a < b
      ? [
          [
            name,
            a,
            b === '9999-12-31' ? null : b,
            null,
            [lon, lat, Math.round(h.area)],
            bbox,
            ways,
            2,
          ],
        ]
      : [];
  };
  const early = earlyHolder(h);
  if (early) return add(early);

  // The former Boer administration ended during the South African War.
  // https://libsysdigi.library.illinois.edu/ilharvest/Africana/Books2011-05/469190/469190_1925/469190_1925_opt.pdf#page=4
  if (start === '1902-05-31' && at(31.468, -26.696) && adjoining('Transvaal Colony'))
    return add('Swaziland');

  // Upper Ubangi followed the neighbouring French administration.
  // https://archivesdiplomatiques.diplomatie.gouv.fr/media/faee8287-d8a8-454b-8c4b-1a6b1a0d5d2b.pdf#page=15
  if (start >= '1903-12-29' && end <= '1909-01-01' && at(24.567, 5.422)) {
    const district = neighbors.find((n) => n === 'Ubangi-Shari' || n === 'Ubangi-Shari-Chad');
    if (district) return add(district);
  }
  // Dan Sai was returned to Siam in the 1907 treaty.
  // https://history.state.gov/historicaldocuments/frus1907p2/d373
  if (end === '1907-03-23' && at(101.025, 17.379) && adjoining('Indochinese Union'))
    return add('Indochinese Union');

  // Provisional southern Carinthian districts before the South Slav union.
  // https://www.gov.si/assets/organi-v-sestavi/Arhiv-RS/Razstave-/Slovenci-za-zmiraj-gre/Pano-2.pdf#page=1
  const slovenes = 'State of Slovenes, Croats and Serbs';
  if (end === '1918-12-01' && adjoining(slovenes) && (at(14.846, 46.484) || at(14.49, 46.372)))
    return add(slovenes, '1918-11-06');

  // Civil boundary in the former Albanian districts pending demarcation.
  // https://library.law.fsu.edu/Digital-Collections/LimitsinSeas/pdf/ibs116.pdf#page=6
  if (
    start >= '1918-11-24' &&
    end <= '1925-01-31' &&
    adjoining('Principality of Albania') &&
    (at(20.564, 42.281) || at(20.569, 41.369))
  )
    return add('Principality of Albania');
  if (start === '1925-01-31' && at(20.873, 40.85) && adjoining('Albanian Republic'))
    return add('Albanian Republic');

  // Both adjacent German versions cover the Saar, but during this interval
  // it was governed by a League of Nations commission.
  // https://digitallibrary.un.org/record/811444/files/S_2015_809-EN.pdf#page=2
  if (
    start === '1920-01-10' &&
    end === '1935-03-01' &&
    at(6.991, 49.328) &&
    adjoining('German Reich')
  )
    return add('Territory of the Saar Basin');

  // Upper San and Medyka. Keep these areas on the Soviet side until
  // the Polish outlines appear, using the OHM transition days.
  // https://ipn.gov.pl/pl/historia-z-ipn/archiwum/219519%2CRyszard-Sodel-Siekierka-na-kijek-Korekta-graniczna-z-1951-r.html
  // https://monografie.upjp2.edu.pl/wn/catalog/download/64/61/1519?inline=1#page=3
  if (
    start === '1945-08-01' &&
    h.before.includes('Soviet Union') &&
    h.after.includes('Poland') &&
    (at(22.607, 49.29) || at(22.929, 49.817))
  )
    return add('Soviet Union');

  // Do not project the agreed boundary back into the earlier dispute.
  // https://treaties.un.org/doc/Publication/Monthly%20Statement/1975/10/monstate.pdf#page=15
  // https://treaties.un.org/doc/publication/unts/volume%20984/volume-984-i-14375-english.pdf
  const mongolia = "Mongolian People's Republic";
  if (
    start === '1949-10-01' &&
    adjoining(mongolia) &&
    h.after.includes('Mongolia') &&
    (at(118.868, 47.647) || at(119.659, 46.955))
  )
    return add(mongolia, '1963-03-25');

  // Boundary rectification near the Table Mountains. Follow the successive
  // names of Czechoslovakia after ratification.
  // https://www.slov-lex.sk/ezbierky/pravne-predpisy/SK/ZZ/1959/23/19590707.html
  if (
    start >= '1951-06-11' &&
    end <= '1993-01-01' &&
    adjoining('Poland') &&
    (at(16.302, 50.503) || at(16.218, 50.407) || at(16.397, 50.32))
  ) {
    const other = neighbors.find((n) => n.startsWith('Czech'));
    if (other) return [...add('Poland', start, '1959-02-14'), ...add(other, '1959-02-14')];
  }

  // San'kovo-Medvezhye retained its Russian affiliation after 1991.
  // https://www.rbth.com/travel/332745-russian-exclave-belarus-sankovo-medvezhye/amp
  if (start === '1991-12-26' && adjoining('Belarus') && at(31.559, 52.477)) return add('Russia');

  // An unmapped pocket can be disputed or contain multiple polities.
  // Its neutral land colour never creates a new border or named claimant.
  return [];
}
