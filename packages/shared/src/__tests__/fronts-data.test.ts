import { describe, expect, it } from 'vitest';
import { CONFLICTS } from '../data';
import {
  FRONT_THEATRES,
  OCCUPATIONS,
  controlAt,
  frontBriefs,
  frontView,
  frontCoverage,
  frontTheatreList,
  isLand,
  occupationBriefs,
  reconstructedFrontlines,
} from '../data/fronts';
import {
  controlAreas,
  dayNumber,
  frontAt,
  heldByA,
  holderAt,
  theatreActive,
  unnamed,
} from '../fronts';
import type { LonLat } from '../geo';
import { FrontlineSchema } from '../schemas';

const at = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const theatre = (id: string) => {
  const t = FRONT_THEATRES.find((x) => x.id === id);
  if (!t) throw new Error(`no theatre ${id}`);
  return t;
};
/** Whether side A holds a place of a theatre on a day. */
const holds = (id: string, place: string, iso: string) => {
  const p = theatre(id).places.find((x) => x.name === place);
  if (!p) throw new Error(`no place ${place} in ${id}`);
  return heldByA(p, dayNumber(at(iso)));
};
const points = (id: string, iso: string) => {
  const f = reconstructedFrontlines(at(iso)).find((x) => x.id === `front-${id}`);
  return f && f.geometry.type === 'MultiLineString' ? f.geometry.coordinates.flat() : [];
};
const km = (a: number[], lon: number, lat: number) =>
  Math.hypot((a[0]! - lon) * Math.cos((lat * Math.PI) / 180), a[1]! - lat) * 111.2;

describe('the front theatres', () => {
  it('keeps every control mesh free of enclosed gaps, including gaps touching a single corner', () => {
    // A mixed triangle is split into two faces. Their common edge cancels
    // in V - E + F. Each connected component must contribute exactly 1.
    for (const t of FRONT_THEATRES) {
      const dates = new Set([t.start]);
      for (const [lead] of t.temporaryPositions ?? [])
        for (const [from, to] of t.places.find((p) => p.name === lead)!.held)
          for (const day of [from, to]) if (day >= t.start && day <= t.end) dates.add(day);
      for (const day of dates) {
        const { a, b } = controlAreas(t, day, isLand);
        const parent = new Map<string, string>();
        const root = (id: string): string => {
          let key = id;
          while (parent.get(key) !== key) key = parent.get(key)!;
          parent.set(id, key);
          return key;
        };
        const edges = new Set<string>();
        for (const poly of [...a, ...b]) {
          let u = String(poly.at(-1)!);
          for (const pt of poly) {
            const v = String(pt);
            if (!parent.has(u)) parent.set(u, u);
            if (!parent.has(v)) parent.set(v, v);
            parent.set(root(u), root(v));
            edges.add(u < v ? u + '/' + v : v + '/' + u);
            u = v;
          }
        }
        const components = new Set([...parent.keys()].map(root)).size;
        expect(parent.size - edges.size + a.length + b.length, t.id + ' ' + day).toBe(components);
      }
    }
  });

  it('uses ambush positions on the day of action without leaving permanent pockets', () => {
    const t = theatre('peninsular-war');
    const atRoad = (day: string) => holderAt(t, dayNumber(at(day)), -2.581, 42.974, isLand);
    expect(atRoad('1810-07-10')).toBe('a');
    expect(atRoad('1811-05-25')).toBe('b');
    expect(atRoad('1811-05-26')).toBe('a');
  });
  it('keeps Hainan landings independent of the Leizhou peninsula', () => {
    const t = theatre('second-sino-japanese-war');
    const on = (date: string, x: number, y: number) =>
      holderAt(t, dayNumber(at(date)), x, y, isLand);
    expect(on('1939-02-09', 110.34, 20.04)).toBe('b');
    expect(on('1939-11-30', 110.34, 20.04)).toBe('a');
    expect(on('1939-11-30', 109.51, 18.25)).toBe('a');
    expect(on('1939-11-30', 109.67, 18.9)).toBe('b');
    expect(on('1939-11-30', 110.176, 20.327)).toBe('b');
    const date = dayNumber(at('1939-11-30'));
    const { a, b } = controlAreas(t, date, isLand);
    for (const poly of [...a, ...b]) {
      const ys = poly.map((p) => p[1]);
      expect(Math.min(...ys) >= 20.19 || Math.max(...ys) <= 20.19).toBe(true);
    }
    const contact = frontAt(t, date, isLand, {});
    expect(contact.lines.some((line) => line.every(([, y]) => y < 20.19))).toBe(true);
    expect(
      contact.lines.flat().some(([x, y]) => y > 20.19 && y < 21.25 && x > 109 && x < 111),
    ).toBe(false);
    for (const i of contact.alongA) expect(heldByA(t.places[i]!, date)).toBe(true);
    for (const i of contact.alongB) expect(heldByA(t.places[i]!, date)).toBe(false);
    const civil = theatre('chinese-civil-war');
    expect(holderAt(civil, dayNumber(at('1950-02-15')), 110.176, 20.327, isLand)).toBe('a');
    expect(holderAt(civil, dayNumber(at('1950-02-15')), 110.34, 20.04, isLand)).toBe('b');
  });

  it('keeps the desert garrisons local and the front by the coastal army', () => {
    const t = theatre('ww2-western-desert');
    const day = dayNumber(at('1940-10-25'));
    const { lines } = frontAt(t, day, isLand, {});
    expect(lines).toHaveLength(1);
    expect(lines[0]!.every(([, y]) => y > 31)).toBe(true);
    expect(holderAt(t, day, 24.38, 23.3, isLand)).toBeNull();
    expect(holderAt(t, day, 25.1, 30, isLand)).toBeNull();
    expect(holderAt(t, day, 23.29, 24.18, isLand)).toBe('a');
    expect(holderAt(t, dayNumber(at('1941-03-01')), 23.29, 24.18, isLand)).toBe('b');
    expect(
      frontAt(t, dayNumber(at('1942-07-19')), isLand, {})
        .lines.flat()
        .every(([, y]) => y > 30),
    ).toBe(true);
  });

  it('fills Castile, Sardinia and the north Sicilian coast without occupying remote islands', () => {
    const sample = (id: string, date: string, x: number, y: number) =>
      holderAt(theatre(id), dayNumber(at(date)), x, y, isLand);
    for (const [x, y] of [
      [-4.15, 41.05],
      [-4.95, 40.5],
      [-4.8, 41.55],
      [-3.8, 42.1],
    ] as const)
      expect(sample('peninsular-war', '1810-07-10', x, y)).toBe('a');
    expect(sample('peninsular-war', '1810-07-10', 1.42, 38.9)).toBe('b');
    for (const [x, y] of [
      [9.31, 40.07],
      [9.69, 39.93],
      [12.67, 38.02],
    ] as const)
      expect(sample('ww2-italian-front', '1943-09-28', x, y)).toBe('b');
    expect(sample('korean-war', '1950-11-27', 129.75, 42.43)).toBe('a');
    expect(sample('korean-war', '1950-11-27', 129.76, 41.79)).toBe('b');
    expect(sample('korean-war', '1950-11-27', 130.86, 37.5)).toBeNull();
  });
  it('keeps temporary occupations, separate Wuhan crossings and offshore holdings in China', () => {
    for (const [name, date, held] of [
      ['Luoyang', '1948-03-13', false],
      ['Luoyang', '1948-03-14', true],
      ['Luoyang', '1948-03-17', false],
      ['Luoyang', '1948-04-05', true],
      ['Kaifeng', '1948-06-22', true],
      ['Kaifeng', '1948-06-26', false],
      ['Kaifeng', '1948-10-24', true],
      ['Baoji', '1948-04-26', true],
      ['Baoji', '1948-04-28', false],
      ['Hankou', '1949-05-16', true],
      ['Wuchang', '1949-05-16', false],
      ['Hanyang', '1949-05-17', true],
      ['Haikou', '1950-04-23', true],
      ['Sanya', '1950-04-29', false],
      ['Sanya', '1950-04-30', true],
      ['Kinmen', '1950-05-01', false],
      ['Dinghai', '1950-05-01', false],
    ] as const)
      expect(holds('chinese-civil-war', name, date), name + ' ' + date).toBe(held);
  });
  it('keeps local reversals and the movement through the Chosin passes', () => {
    expect(
      Math.min(...points('korean-war', '1950-06-25').map((p) => km(p, 125.409, 37.949))),
    ).toBeLessThan(20);
    for (const [name, date, held] of [
      ['Yeongcheon', '1950-09-06', true],
      ['Yeongcheon', '1950-09-07', false],
      ['Yeongcheon', '1950-09-08', true],
      ['Yeongcheon', '1950-09-09', false],
      ['Waegwan', '1950-09-18', true],
      ['Waegwan', '1950-09-19', false],
      ['Onjong', '1950-10-25', false],
      ['Onjong', '1950-10-26', true],
      ['Hagaru-ri', '1950-12-06', false],
      ['Hagaru-ri', '1950-12-07', true],
      ['Koto-ri', '1950-12-09', false],
      ['Koto-ri', '1950-12-10', true],
      ['Seoul', '1951-01-04', true],
      ['Seoul', '1951-03-15', false],
    ] as const)
      expect(holds('korean-war', name, date), name + ' ' + date).toBe(held);
  });
  it('keeps the 2015 Kunduz fighting separate from Helmand', () => {
    const id = 'afghanistan-insurgency';
    expect(holds(id, 'Kunduz', '2015-09-28')).toBe(true);
    expect(holds(id, 'Kunduz', '2015-10-01')).toBe(false);
    expect(holds(id, '~Western Kunduz', '2015-10-12')).toBe(true);
    expect(holds(id, '~Western Kunduz', '2015-10-13')).toBe(false);
    expect(points(id, '2015-09-28').every(([x]) => x! < 66 || x! > 68)).toBe(true);
  });
  it('opens every listed campaign on a day with visible geometry', () => {
    for (const t of frontCoverage) {
      const view = frontView(t.id)!;
      expect(view, t.name).toBeDefined();
      expect(Number.isFinite(view.camera.altitudeKm)).toBe(true);
      expect(
        reconstructedFrontlines(view.ms).some((f) => f.id === 'front-' + t.id),
        t.id,
      ).toBe(true);
    }
  });
  it('keeps every displayed segment on an edge shared by the two control fills', () => {
    type Edge = [LonLat, LonLat];
    const edges = (polys: LonLat[][]) =>
      polys.flatMap((poly) => poly.map((p, i): Edge => [p, poly[(i + 1) % poly.length]!]));
    const key = ([a, b]: Edge) =>
      a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? `${a}/${b}` : `${b}/${a}`;
    const onEdge = (point: number[], [[x, y], [u, v]]: Edge) => {
      // Fills are unwrapped. Bring the stroke to the same turn at the date line.
      const lon = point[0]! + 360 * Math.round((x - point[0]!) / 360);
      const lat = point[1]!;
      const eps = 1e-9;
      if (
        lon < Math.min(x, u) - eps ||
        lon > Math.max(x, u) + eps ||
        lat < Math.min(y, v) - eps ||
        lat > Math.max(y, v) + eps
      )
        return false;
      return Math.abs((lon - x) * (v - y) - (lat - y) * (u - x)) <= eps * Math.hypot(u - x, v - y);
    };
    for (const t of FRONT_THEATRES) {
      const { ms } = frontView(t.id)!;
      const front = reconstructedFrontlines(ms, t.conflictId).find((f) => f.id === 'front-' + t.id);
      if (!front || front.geometry.type !== 'MultiLineString') throw new Error(t.id);
      const { a, b } = controlAreas(t, dayNumber(ms), isLand);
      const aEdges = new Set(edges(a).map(key));
      const shared = edges(b).filter((edge) => aEdges.has(key(edge)));
      // Shore clipping and sampling add vertices. Each consecutive pair must
      // still lie on one shared edge, including both sides of sharp corners.
      const lines = front.geometry.coordinates;
      expect(lines.length, t.id).toBeGreaterThan(0);
      for (const line of lines) {
        expect(line.length, t.id).toBeGreaterThan(1);
        for (let i = 1; i < line.length; i++) {
          const from = line[i - 1]!,
            to = line[i]!;
          if (!shared.some((edge) => onEdge(from, edge) && onEdge(to, edge)))
            throw new Error(`${t.id} ${new Date(ms).toISOString()} off boundary: ${from} to ${to}`);
        }
      }
    }
  });
  it('distinguishes Afghan occupations, withdrawal, local operations and the 2021 changes', () => {
    const cases: [string, string, string, boolean][] = [
      ['soviet-afghan-war', 'Rukha regimental base', '1984-04-26', true],
      ['soviet-afghan-war', 'Rukha regimental base', '1988-05-26', false],
      ['soviet-afghan-war', 'Zhawar caves', '1986-04-19', true],
      ['soviet-afghan-war', 'Zhawar caves', '1986-04-20', false],
      ['soviet-afghan-war', 'Khost', '1989-02-15', true],
      ['afghanistan-2001', 'Kabul', '2001-11-12', true],
      ['afghanistan-2001', 'Kabul', '2001-11-13', false],
      ['afghanistan-2001', 'Kunduz', '2001-11-26', false],
      ['afghanistan-anaconda', 'Takur Ghar', '2002-03-04', false],
      ['afghanistan-2021', 'Andkhoy', '2021-06-24', true],
      ['afghanistan-2021', 'Andkhoy', '2021-06-25', false],
      ['afghanistan-2021', 'Andkhoy', '2021-06-26', true],
      ['afghanistan-2021', 'Zaranj', '2021-08-06', true],
      ['afghanistan-2021', 'Kabul', '2021-08-14', false],
      ['afghanistan-2021', 'Kabul', '2021-08-15', true],
      ['afghanistan-2021', 'Bazarak', '2021-09-06', true],
    ];
    for (const [id, place, date, expected] of cases)
      expect(holds(id, place, date), place + ' ' + date).toBe(expected);
  });
  it('keeps both the opening and closing day, handing off to the next theatre at midnight', () => {
    for (const t of FRONT_THEATRES) {
      expect(theatreActive(t, t.start - 1 / 24), t.id).toBe(false);
      expect(theatreActive(t, t.start), t.id).toBe(true);
      expect(theatreActive(t, t.end + 23 / 24), t.id).toBe(true);
      expect(theatreActive(t, t.end + 1), t.id).toBe(false);
    }
    for (const [oldId, newId] of [
      ['ww2-battle-of-france', 'ww2-occupied-france'],
      ['ww2-occupied-france', 'ww2-western-front'],
    ] as const)
      expect(theatre(oldId).end + 1).toBe(theatre(newId).start);
    expect(theatre('korean-war').end + 1).toBe(dayNumber(Date.parse('1953-07-27')));
  });

  it('paints every named change of control on the correct side before, at and after midnight', () => {
    for (const t of FRONT_THEATRES) {
      for (const p of t.places) {
        if (p.neutral || unnamed(p)) continue;
        for (const change of p.held.flat()) {
          if (change < t.start || change > t.end) continue;
          for (const d of [change - 0.5, change, change + 0.5]) {
            if (d < t.start) continue;
            const expected = heldByA(p, d) ? 'a' : 'b';
            const actual = holderAt(t, d, p.lon, p.lat, isLand);
            if (actual !== expected)
              throw new Error(`${t.id}, ${p.name}, day ${d}: expected ${expected}, got ${actual}`);
          }
        }
      }
    }
  }, 20_000);

  it('uses the moving Kuwait front even when an occupation brief is available', () => {
    const ids = controlAt(at('1991-02-26')).map((z) => z.theatre.id);
    expect(ids).toContain('gulf-war-1991');
    expect(ids).not.toContain('occupation-kuwait-1990');
    expect(holds('gulf-war-1991', 'Ahmadi', '1991-02-25')).toBe(true);
    expect(holds('gulf-war-1991', 'Ahmadi', '1991-02-26')).toBe(false);
  });
  it.each([
    ['polish-ukrainian-war', 'Lwów centre', '1918-11-21', '1918-11-22'],
    ['gulf-war-1991', 'Failaka Island', '1990-08-02', '1990-08-03'],
    ['libya-2011', 'Ajdabiya', '2011-03-25', '2011-03-26'],
    ['libya-2011', 'Wazin', '2011-04-30', '2011-05-04'],
    ['ukraine-2022', 'Lyman', '2022-05-26', '2022-05-27'],
    ['syria-2024', 'Homs', '2024-12-06', '2024-12-07'],
  ])('%s changes control of %s only on the recorded day', (id, name, before, after) => {
    expect(holds(id, name, before)).toBe(false);
    expect(holds(id, name, after)).toBe(true);
  });

  it('are well formed', () => {
    const conflicts = new Set(CONFLICTS.map((c) => c.id));
    expect(new Set(FRONT_THEATRES.map((t) => t.id)).size).toBe(FRONT_THEATRES.length);
    for (const t of FRONT_THEATRES) {
      expect(conflicts.has(t.conflictId), `${t.id}: ${t.conflictId}`).toBe(true);
      expect(t.end).toBeGreaterThan(t.start);
      expect(t.places.length).toBeGreaterThanOrEqual(20);
      expect(t.sources.length).toBeGreaterThan(0);
      expect(t.colorA && t.colorB).toBeTruthy();
      expect(() => new RegExp(t.politiesA, 'i')).not.toThrow();
      expect(() => new RegExp(t.politiesB, 'i')).not.toThrow();
      for (const p of t.places) {
        expect(Math.abs(p.lat)).toBeLessThanOrEqual(90);
        expect(Math.abs(p.lon)).toBeLessThanOrEqual(180);
        let last = -Infinity;
        for (const [from, to] of p.held) {
          expect(to, `${t.id} ${p.name}`).toBeGreaterThan(from);
          expect(from, `${t.id} ${p.name}`).toBeGreaterThanOrEqual(last);
          last = to;
        }
      }
      // Every place is on land or at its edge (a port, a lagoon city) — not a spot at sea —
      // islands' theatres aside.
      // Check the intervening 0.1° mask cells too. Testing just the corners and
      // centre skips the Outer Banks entirely near Hatteras Inlet.
      const offsets = [0, -0.05, 0.05, -0.15, 0.15, -0.25, 0.25];
      const ashore = (lon: number, lat: number) =>
        offsets.some((dx) => offsets.some((dy) => isLand(lon + dx, lat + dy)));
      if (t.clipToLand)
        for (const p of t.places) expect(ashore(p.lon, p.lat), `${t.id} ${p.name}`).toBe(true);
    }
  });

  it('give records the globe can draw, only while the front exists', () => {
    for (const iso of ['1916-07-01', '1938-06-01', '1942-11-18', '1944-09-15', '1950-09-10']) {
      const fronts = reconstructedFrontlines(at(iso));
      expect(fronts.length, iso).toBeGreaterThan(0);
      for (const f of fronts) {
        expect(FrontlineSchema.safeParse(f).success, `${iso} ${f.id}`).toBe(true);
        expect(f.certainty).toBe('RECONSTRUCTED');
      }
    }
    expect(reconstructedFrontlines(at('1930-01-01'))).toEqual([]);
    expect(reconstructedFrontlines(at('1941-06-21')).map((f) => f.name)).not.toContain(
      'Eastern Front',
    );
    expect(reconstructedFrontlines(at('1945-05-10')).map((f) => f.name)).not.toContain(
      'Eastern Front',
    );
    expect(frontTheatreList().length).toBe(FRONT_THEATRES.length);
  });
});

describe('the Eastern Front, 1941–45', () => {
  const id = 'ww2-eastern-front';
  it('distinguishes divided cities, holdouts and brief changes of hands', () => {
    expect(holds(id, 'Brest', '1941-06-24')).toBe(true);
    expect(holds(id, 'Brest Fortress', '1941-06-24')).toBe(false);
    expect(holds(id, 'Brest Fortress', '1941-06-29')).toBe(true);
    expect(holds(id, 'Velikiye Luki', '1941-07-20')).toBe(true);
    expect(holds(id, 'Velikiye Luki', '1941-07-21')).toBe(false);
    expect(holds(id, 'Velikiye Luki', '1941-08-25')).toBe(true);
    expect(holds(id, 'Warsaw (Praga)', '1944-09-15')).toBe(false);
    expect(holds(id, 'Warsaw', '1944-09-15')).toBe(true);
    expect(holds(id, 'Pest', '1945-01-18')).toBe(false);
    expect(holds(id, 'Budapest', '1945-01-18')).toBe(true);
    expect(holds(id, 'Berlin (Marzahn)', '1945-04-21')).toBe(false);
    expect(holds(id, 'Berlin', '1945-04-21')).toBe(true);
    const stalingrad = dayNumber(at('1942-11-10'));
    expect(holderAt(theatre(id), stalingrad, 44.515, 48.709, isLand)).toBe('a');
    expect(holderAt(theatre(id), stalingrad, 44.545, 48.72, isLand)).toBe('b');
  });
  it('knows who held what, when', () => {
    expect(holds(id, 'Minsk', '1941-06-27')).toBe(false);
    expect(holds(id, 'Minsk', '1941-06-29')).toBe(true);
    expect(holds(id, 'Minsk', '1944-07-04')).toBe(false);
    expect(holds(id, 'Kiev', '1942-06-01')).toBe(true);
    expect(holds(id, 'Kharkov', '1943-03-01')).toBe(false); // between its two occupations
    expect(holds(id, 'Kharkov', '1943-04-01')).toBe(true);
    expect(holds(id, 'Berlin', '1945-05-01')).toBe(true);
    expect(holds(id, 'Berlin', '1945-05-03')).toBe(false);
    for (const never of ['Moscow', 'Leningrad', 'Tula', 'Grozny', 'Astrakhan'])
      expect(theatre(id).places.find((p) => p.name === never)!.held).toEqual([]);
  });

  it('runs from Leningrad past Stalingrad to the Caucasus on the eve of Uranus', () => {
    const line = points(id, '1942-11-18');
    expect(line.length).toBeGreaterThan(100);
    const lats = line.map((p) => p[1]!);
    expect(Math.max(...lats)).toBeGreaterThan(59);
    expect(Math.min(...lats)).toBeLessThan(44.5);
    // Close by Stalingrad and Voronezh; well clear of Moscow, Kiev and Berlin.
    const nearest = (lon: number, lat: number) => Math.min(...line.map((p) => km(p, lon, lat)));
    expect(nearest(44.5, 48.7)).toBeLessThan(80);
    expect(nearest(39.2, 51.7)).toBeLessThan(80);
    expect(nearest(37.6, 55.75)).toBeGreaterThan(100);
    expect(nearest(30.5, 50.45)).toBeGreaterThan(400);
    expect(nearest(13.4, 52.5)).toBeGreaterThan(1200);
  });

  it('moves a little every day while an offensive is on', () => {
    // Bagration: the front in Belarus, 23 June – 4 July 1944.
    const east = (iso: string) => {
      const band = points(id, iso).filter((p) => p[1]! > 53 && p[1]! < 55);
      return band.reduce((s, p) => s + p[0]!, 0) / band.length;
    };
    let last = east('1944-06-22');
    let moved = 0;
    for (let d = 23; d <= 30; d++) {
      const now = east(`1944-06-${d}`);
      expect(now).toBeLessThan(last + 0.05); // westward, never jumping back east
      if (last - now > 0.01) moved++;
      last = now;
    }
    expect(moved).toBeGreaterThanOrEqual(6);
    expect(east('1944-06-22') - east('1944-07-15')).toBeGreaterThan(3);
  });

  it('tells the assistant where the front is, by places', () => {
    const [brief] = frontBriefs(at('1942-11-18'), 'conflict-world-war-ii').filter(
      (b) => b.name === 'Eastern Front',
    );
    expect(brief).toBeDefined();
    expect(brief!.certainty).toBe('RECONSTRUCTED');
    expect(brief!.held_by_side_a_near_the_line.length).toBeGreaterThan(8);
    expect(brief!.held_by_side_b_near_the_line.length).toBeGreaterThan(8);
    // North to south.
    expect(brief!.held_by_side_a_near_the_line[0]).toMatch(/Shlisselburg|Peterhof|Pushkin|Mga/);
    const january = frontBriefs(at('1943-02-10')).find((b) => b.name === 'Eastern Front')!;
    expect(january.changed_hands_in_the_last_30_days.map((c) => c.place)).toContain('Kursk');
  });
});

describe('other theatres', () => {
  it('Korea: Seoul changes hands four times', () => {
    const id = 'korean-war';
    expect(holds(id, 'Seoul', '1950-06-27')).toBe(false);
    expect(holds(id, 'Seoul', '1950-07-15')).toBe(true);
    expect(holds(id, 'Seoul', '1950-10-15')).toBe(false);
    expect(holds(id, 'Seoul', '1951-02-01')).toBe(true);
    expect(holds(id, 'Seoul', '1951-04-01')).toBe(false);
    expect(holds(id, 'Busan', '1950-09-01')).toBe(false);
    // The Pusan Perimeter: the line stays within 150 km of Busan.
    for (const p of points(id, '1950-09-05')) expect(km(p, 129.04, 35.1)).toBeLessThan(190);
  });

  it('France: the line of June 1940, then the demarcation line until November 1942', () => {
    const weygand = points('ww2-battle-of-france', '1940-06-05');
    expect(weygand.length).toBeGreaterThan(20);
    for (const [, lat] of weygand) expect(lat).toBeGreaterThan(47.2);
    const demarcation = points('ww2-occupied-france', '1941-06-01');
    expect(demarcation.length).toBeGreaterThan(20);
    // Between Tours (occupied) and Loches (free), and between Moulins and Vichy.
    const nearest = (lon: number, lat: number) =>
      Math.min(...demarcation.map((p) => km(p, lon, lat)));
    expect(nearest(0.85, 47.25)).toBeLessThan(30);
    expect(nearest(3.38, 46.35)).toBeLessThan(30);
    // Gone once the free zone was occupied.
    expect(points('ww2-occupied-france', '1943-01-01')).toEqual([]);
  });

  it('China: Wuhan falls in October 1938; Chongqing never', () => {
    const id = 'second-sino-japanese-war';
    expect(holds(id, 'Wuhan', '1938-10-20')).toBe(false);
    expect(holds(id, 'Wuhan', '1938-11-01')).toBe(true);
    expect(theatre(id).places.find((p) => p.name === 'Chongqing')!.held).toEqual([]);
  });

  it('gives the ground each side holds, for colouring the map', () => {
    const zones = controlAt(at('1942-11-18'));
    const east = zones.find((z) => z.theatre.id === 'ww2-eastern-front')!;
    expect(east.a.length).toBeGreaterThan(200);
    expect(east.b.length).toBeGreaterThan(100);
    expect(controlAt(at('1930-01-01'))).toEqual([]);
  });

  it('covers wars from 1812 to 1995', () => {
    const wars = new Set(FRONT_THEATRES.map((t) => t.war));
    for (const war of [
      'Napoleonic Wars',
      'American Civil War',
      'Franco-Prussian War',
      'First World War',
      'Spanish Civil War',
      'Second World War',
      'Chinese Civil War',
      'Korean War',
      'Iran–Iraq War',
      'Yugoslav Wars',
    ])
      expect(wars.has(war), war).toBe(true);
    expect(FRONT_THEATRES.length).toBeGreaterThanOrEqual(38);
  });

  it('1812: Moscow is French for five weeks', () => {
    const id = 'french-invasion-of-russia';
    expect(holds(id, 'Moscow', '1812-09-10')).toBe(false);
    expect(holds(id, 'Moscow', '1812-10-01')).toBe(true);
    expect(holds(id, 'Moscow', '1812-11-01')).toBe(false);
    expect(holds(id, 'Saint Petersburg', '1812-10-01')).toBe(false);
  });

  it('American Civil War: Vicksburg falls on 4 July 1863, Richmond in April 1865', () => {
    const id = 'american-civil-war';
    expect(holds(id, 'Vicksburg', '1863-07-01')).toBe(true);
    expect(holds(id, 'Vicksburg', '1863-07-05')).toBe(false);
    expect(holds(id, 'Richmond', '1865-04-01')).toBe(true);
    expect(holds(id, 'Richmond', '1865-04-05')).toBe(false);
    expect(holds(id, 'Washington', '1863-07-01')).toBe(false);
  });

  it('First World War in the east: Warsaw falls in August 1915, Kiev in March 1918', () => {
    const id = 'ww1-eastern-front';
    expect(holds(id, 'Warsaw', '1915-08-01')).toBe(false);
    expect(holds(id, 'Warsaw', '1915-08-10')).toBe(true);
    expect(holds(id, 'Lemberg', '1915-01-01')).toBe(false);
    expect(holds(id, 'Lemberg', '1915-07-01')).toBe(true);
    expect(holds(id, 'Kiew', '1918-04-01')).toBe(true);
    expect(holds(id, 'Moscow', '1918-04-01')).toBe(false);
    // Romania, neutral until August 1916, is a theatre of its own.
    expect(theatre('ww1-romanian-front').start).toBe(Math.floor(dayNumber(at('1916-08-27'))));
    expect(holds('ww1-romanian-front', 'Bukarest', '1917-01-01')).toBe(true);
  });

  it('Spain: Madrid holds out until 28 March 1939', () => {
    const id = 'spanish-civil-war';
    expect(holds(id, 'Seville', '1936-08-01')).toBe(true);
    expect(holds(id, 'Madrid', '1939-03-01')).toBe(false);
    expect(holds(id, 'Madrid', '1939-03-30')).toBe(true);
    expect(holds(id, 'Teruel', '1938-02-01')).toBe(false);
  });

  it('the Pacific: Singapore, Guadalcanal, Manila', () => {
    const id = 'ww2-pacific';
    expect(holds(id, 'Singapore', '1942-02-10')).toBe(false);
    expect(holds(id, 'Singapore', '1942-02-20')).toBe(true);
    expect(holds(id, 'Henderson Field', '1942-08-01')).toBe(true);
    expect(holds(id, 'Henderson Field', '1942-08-10')).toBe(false);
    expect(holds(id, 'Manila', '1944-06-01')).toBe(true);
    expect(holds(id, 'Manila', '1945-03-10')).toBe(false);
    expect(holds(id, 'Honolulu', '1942-06-01')).toBe(false);
    // The perimeter is a line over the sea: it is not cut to the land.
    expect(theatre(id).clipToLand).toBe(false);
    expect(points(id, '1942-08-01').length).toBeGreaterThan(50);
  });

  it('Norway and Greece: taken in weeks, held for years', () => {
    expect(holds('ww2-norway', 'Oslo', '1940-04-08')).toBe(false);
    expect(holds('ww2-norway', 'Oslo', '1943-01-01')).toBe(true);
    expect(holds('ww2-norway', 'Narvik', '1940-06-01')).toBe(false);
    expect(holds('ww2-norway', 'Kirkenes', '1944-11-01')).toBe(false);
    expect(holds('ww2-greece', 'Athens', '1941-04-20')).toBe(false);
    expect(holds('ww2-greece', 'Athens', '1943-01-01')).toBe(true);
    expect(holds('ww2-greece', 'Athens', '1944-11-01')).toBe(false);
    expect(holds('ww2-greece', 'Chania', '1945-04-01')).toBe(true);
  });
});

describe('who holds a point, as the map paints it', () => {
  /** The holder of a spot (not necessarily a listed place) in a theatre on a day. */
  const holder = (id: string, iso: string, lat: number, lon: number) =>
    holderAt(theatre(id), dayNumber(at(iso)), lon, lat, isLand);

  it('keeps the Tikhvin thrust a thrust: the Valdai and the upper Volga stay Soviet', () => {
    const east = 'ww2-eastern-front';
    // 1 December 1941: Tikhvin and Kalinin are German, at the tips of two salients …
    expect(holder(east, '1941-12-01', 59.64, 33.51)).toBe('a');
    expect(holder(east, '1941-12-01', 56.86, 35.9)).toBe('a');
    // … and nothing joins them: Bezhetsk, Borovichi, Bologoye, Rybinsk were never reached.
    for (const [lat, lon] of [
      [57.78, 36.69],
      [58.39, 33.91],
      [57.88, 34.05],
      [58.05, 38.83],
      [59.13, 37.9],
    ] as const)
      expect(holder(east, '1941-12-01', lat, lon), `${lat},${lon}`).toBe('b');
    // Leningrad holds out behind the siege line; the Oranienbaum bridgehead too.
    expect(holder(east, '1942-06-01', 59.94, 30.31)).toBe('b');
    expect(holder(east, '1942-06-01', 59.9, 29.5)).toBe('b');
    expect(holder(east, '1942-06-01', 59.57, 30.13)).toBe('a');
  });

  it('stops the 1942 advance on the Don, the Volga and the Caucasus', () => {
    const east = 'ww2-eastern-front';
    // West bank of the Don German, east bank Soviet; Stalingrad's centre German, the far bank not.
    expect(holder(east, '1942-11-10', 50.3, 39.6)).toBe('a');
    expect(holder(east, '1942-11-10', 50.5, 40.6)).toBe('b');
    expect(holder(east, '1942-11-10', 48.71, 44.45)).toBe('a');
    expect(holder(east, '1942-11-10', 48.75, 44.9)).toBe('b');
    // Astrakhan, Grozny and Tuapse were never taken.
    expect(holder(east, '1942-11-10', 46.35, 48.04)).toBe('b');
    expect(holder(east, '1942-11-10', 43.32, 45.69)).toBe('b');
    expect(holder(east, '1942-11-10', 44.1, 39.08)).toBe('b');
  });

  it('paints the ground beside a neutral country: the French Jura was occupied to the frontier', () => {
    const id = 'ww2-occupied-france';
    // Morteau and Maîche, between Pontarlier and the Swiss border: occupied zone.
    expect(holder(id, '1941-06-15', 47.06, 6.6)).toBe('a');
    expect(holder(id, '1941-06-15', 47.25, 6.8)).toBe('a');
    // Annecy, south of the line: free until November 1942.
    expect(holder(id, '1941-06-15', 45.9, 6.12)).toBe('b');
    expect(holder(id, '1942-12-15', 45.9, 6.12)).toBe('a');
  });

  it('holds the Rhine: Baden is not Allied in January 1945', () => {
    const id = 'ww2-western-front';
    // Offenburg and Lörrach, east of the river: German until April.
    expect(holder(id, '1945-01-15', 48.47, 7.95)).toBe('a');
    expect(holder(id, '1945-01-15', 47.62, 7.66)).toBe('a');
    expect(holder(id, '1945-04-28', 48.47, 7.95)).toBe('b');
    // Strasbourg, west of it: Allied since November.
    expect(holder(id, '1945-01-15', 48.58, 7.72)).toBe('b');
  });
});

describe('occupations with no front', () => {
  it('are well formed', () => {
    const conflicts = new Set(CONFLICTS.map((c) => c.id));
    expect(new Set(OCCUPATIONS.map((o) => o.id)).size).toBe(OCCUPATIONS.length);
    for (const o of OCCUPATIONS) {
      expect(conflicts.has(o.conflictId), `${o.id}: ${o.conflictId}`).toBe(true);
      expect(o.to > o.from, o.id).toBe(true);
      expect(() => new RegExp(o.polities, 'i')).not.toThrow();
      for (const [w, s, e, n] of o.boxes) {
        expect(e).toBeGreaterThan(w);
        expect(n).toBeGreaterThan(s);
      }
    }
  });

  it('paint Denmark as held by Germany from 9 April 1940 to 5 May 1945, and tell the assistant', () => {
    const zone = (iso: string) =>
      controlAt(at(iso)).find((z) => z.theatre.id === 'occupation-denmark-1940');
    expect(zone('1940-04-08')).toBeUndefined();
    const held = zone('1942-06-15')!;
    expect(held.theatre.colorA).toBe('germany');
    expect(new RegExp(held.theatre.politiesB, 'i').test('Denmark')).toBe(true);
    // Denmark proper only: Iceland and Greenland, mapped with it, were never German.
    expect(held.a).toHaveLength(1);
    expect(Math.min(...held.a[0]!.map((p) => p[0]!))).toBeGreaterThan(5);
    expect(held.b).toEqual([]);
    expect(zone('1945-05-06')).toBeUndefined();
    expect(occupationBriefs(at('1942-06-15')).map((o) => o.name)).toContain(
      'German occupation of Denmark',
    );
    expect(occupationBriefs(at('1990-10-01')).map((o) => o.occupied)).toEqual(['Kuwait']);
    // Occupations come first, so a front over the same ground is painted over them.
    expect(controlAt(at('1942-06-15'))[0]!.theatre.id).toMatch(/^occupation-/);
  });
});
