import {
  haversineKm,
  normalizePlaceName,
  type FrontTheatre,
  type PlaceName,
} from '@worldlens/shared';

// In campaign view the dot names the town whose control is being shown.
// Natural Earth can place its general map label in a different settlement
// across the front (Narvik, for example). Match only the same nearby city.
// Leave search results, battle coordinates and the LIVE gazetteer alone.
export function campaignLabels(names: PlaceName[], theatres: FrontTheatre[]): PlaceName[] {
  if (!theatres.length) return names;
  const pins = new Map<string, FrontTheatre['places']>();
  for (const t of theatres) {
    for (const p of t.places) {
      if (p.neutral || p.name.startsWith('~')) continue;
      const key = normalizePlaceName(p.name);
      if (!key) continue;
      let list = pins.get(key);
      if (!list) pins.set(key, (list = []));
      list.push(p);
    }
  }
  return names.map((n) => {
    if (n.kind !== 'c' && n.kind !== 'C') return n;
    const options = pins.get(normalizePlaceName(n.name));
    if (!options) return n;
    // Avoid distant namesakes. Where campaigns overlap, prefer the
    // closest town point and keep it stable through changes of hands.
    let distance = 10;
    let best = n;
    for (const p of options) {
      const km = haversineKm(n.lat, n.lon, p.lat, p.lon);
      if (km < distance) {
        distance = km;
        best = { ...n, lat: p.lat, lon: p.lon };
      }
    }
    return best;
  });
}
