/**
 * Borders, country highlight and frontline layers. Political geography is dynamic geometry
 * drawn over the imagery — never baked into textures.
 *
 * Certainty styling:  CERTAIN solid · APPROXIMATE dashed · DISPUTED amber dashed ·
 * RECONSTRUCTED faint dotted.
 *
 * With 3D terrain on, lines are draped on the ground (GroundPolylinePrimitive); lines at sea
 * level would otherwise drift away from mountain borders as the camera tilts or zooms in.
 *
 * Their names (countries, frontlines, a marked place) are drawn on the text layer over the
 * globe (TextOverlay), sharp on any screen; they used to be Cesium labels in the 3D picture.
 * So is a marked city's pin.
 */
import * as Cesium from 'cesium';
import { poleOfInaccessibility, type Frontline, type LonLat, type Poly } from '@worldlens/shared';
import {
  PIN,
  PIN_HEIGHT,
  PIN_NAME_RISE,
  appeared,
  limitsShare,
  nameRise,
  tracePin,
  tracePinDot,
  widthOnScreen,
} from './cityMark';
import { claimOrder, countryNames, giveWay, LABEL_MIN_AREA, type Box } from './countryNames';
import { COLORS, fillColor } from './styles';
import type { OverlayFrame } from './TextOverlay';
import { paintSprite, textStyle, type TextSprites } from './textSprites';

type Certainty = 'CERTAIN' | 'APPROXIMATE' | 'DISPUTED' | 'RECONSTRUCTED';
type Ring = number[][];
type PolyGeom =
  { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] };
export interface BorderFeatureLike {
  properties: { name: string; certainty: Certainty };
  geometry: PolyGeom;
}
/** Boundary lines without polygons (Natural Earth land boundaries: no coastlines). */
export interface BorderLineLike {
  properties: { certainty: Certainty };
  geometry:
    | { type: 'LineString'; coordinates: number[][] }
    | { type: 'MultiLineString'; coordinates: number[][][] };
}

export interface BorderLabel {
  name: string;
  lon: number;
  lat: number;
  /** Size proxy (degrees²); larger entities are labelled first. */
  area: number;
  /** The land the name is written on (km²), where known: the name with less gives way. */
  land?: number;
}

interface Stroke {
  positions: Cesium.Cartesian3[];
  width: number;
  /** Strokes with the same key share one material (one ground primitive). */
  key: string;
  material: () => Cesium.Material;
  /** Its key may be faded (LineSet.fade): a marked city's limits. */
  fades?: boolean;
}

/** What draws a key's strokes: its colour (the alpha is the strength) and the switch. */
interface Faded {
  key: string;
  /** The material's colour — its own copy: a fade must not touch a colour others share. */
  color: Cesium.Color;
  /** The colour's alpha as the material was made: a fade is a share of it. */
  full: number;
  target: { show: boolean };
}

/** Below this share of its strength a stroke is not drawn at all. */
const FADED_OUT = 0.004;

function applyFade(f: Faded, share: number): void {
  f.color.alpha = f.full * share;
  f.target.show = share > FADED_OUT;
}

function strokePositions(points: number[][]): Cesium.Cartesian3[] | null {
  const flat: number[] = [];
  let prev: number[] | undefined;
  for (const pt of points) {
    if (prev && prev[0] === pt[0] && prev[1] === pt[1]) continue;
    flat.push(pt[0]!, pt[1]!);
    prev = pt;
  }
  return flat.length >= 4 ? Cesium.Cartesian3.fromDegreesArray(flat) : null;
}

/**
 * Polylines either on the ellipsoid (cheap) or draped on terrain. Draped lines are built
 * asynchronously, so the lines on screen stay until the new ones are ready — moving through
 * dates then swaps borders instead of blinking them out for a few seconds, and a line does not
 * vanish for a moment when the camera comes close enough for it to be draped.
 *
 * Strokes of one key can be faded together (`fade`): a marked city's limits give way to its pin
 * as the view zooms out.
 */
class LineSet {
  private collection = new Cesium.PolylineCollection();
  private ground: Cesium.GroundPolylinePrimitive[] = [];
  /** On screen until `ground` is ready: the draped lines before it… */
  private outgoing: Cesium.GroundPolylinePrimitive[] = [];
  /** …or the plain lines in `collection`, when the lines have just become draped. */
  private outgoingPlain = false;
  private removeSwap: (() => void) | null = null;
  /** What draws each key now, and what still does until the swap: both follow a fade. */
  private drawn: Faded[] = [];
  private leaving: Faded[] = [];
  private fades = new Map<string, number>();

  constructor(private readonly scene: Cesium.Scene) {
    scene.primitives.add(this.collection);
  }

  set(strokes: Stroke[], clampToGround: boolean): void {
    const draped = clampToGround && Cesium.GroundPolylinePrimitive.isSupported(this.scene);
    if (draped && this.removeSwap) {
      // New lines again before the last ones were all ready. Those already drawn stay on screen,
      // with the lines before them, until these are ready; the rest were never seen, and go.
      const seen = this.ground.filter((p) => p.ready);
      for (const p of this.ground) if (!p.ready) this.scene.groundPrimitives.remove(p);
      this.outgoing.push(...seen);
      this.leaving.push(
        ...this.drawn.filter((f) => seen.includes(f.target as Cesium.GroundPolylinePrimitive)),
      );
    } else {
      // Keep the current lines until their replacement is ready.
      this.dropOutgoing();
      this.outgoing = draped ? this.ground : [];
      this.outgoingPlain = draped && this.collection.length > 0;
      this.leaving = draped ? this.drawn : [];
      if (!draped) {
        for (const p of this.ground) this.scene.groundPrimitives.remove(p);
        this.collection.removeAll();
      }
    }
    this.ground = [];
    this.drawn = [];
    const keys = new Set(strokes.map((s) => s.key));
    for (const key of [...this.fades.keys()]) if (!keys.has(key)) this.fades.delete(key);
    if (draped) {
      const groups = new Map<string, Stroke[]>();
      for (const s of strokes) {
        const group = groups.get(s.key);
        if (group) group.push(s);
        else groups.set(s.key, [s]);
      }
      for (const [key, group] of groups) {
        const material = group[0]!.material();
        const primitive = new Cesium.GroundPolylinePrimitive({
          geometryInstances: group.map(
            (s) =>
              new Cesium.GeometryInstance({
                geometry: new Cesium.GroundPolylineGeometry({
                  positions: s.positions,
                  width: s.width,
                }),
              }),
          ),
          appearance: new Cesium.PolylineMaterialAppearance({ material }),
          asynchronous: true,
        });
        this.scene.groundPrimitives.add(primitive);
        this.ground.push(primitive);
        if (group[0]!.fades) this.track(key, material, primitive);
      }
      if (this.ground.length === 0) {
        // Nothing to wait for: what was on screen goes now.
        this.dropOutgoing();
      } else if ((this.outgoing.length || this.outgoingPlain) && !this.removeSwap) {
        this.removeSwap = this.scene.postRender.addEventListener(() => {
          if (!this.ground.every((p) => p.ready)) return this.scene.requestRender();
          this.dropOutgoing();
          // The frame just drawn still showed the lines that are gone now.
          this.scene.requestRender();
        });
      }
    } else {
      for (const s of strokes) {
        const material = s.material();
        const line = this.collection.add({ positions: s.positions, width: s.width, material });
        if (s.fades) this.track(s.key, material, line as { show: boolean });
      }
    }
    this.scene.requestRender();
  }

  private track(key: string, material: Cesium.Material, target: { show: boolean }): void {
    const uniforms = material.uniforms as { color?: Cesium.Color };
    if (!uniforms.color) return;
    // Material.fromType keeps the very colour it was given (COLORS.highlight, shared by every
    // highlight): the fade works on a copy.
    const color = uniforms.color.clone();
    uniforms.color = color;
    const faded: Faded = { key, color, full: color.alpha, target };
    this.drawn.push(faded);
    const share = this.fades.get(key);
    if (share !== undefined) applyFade(faded, share);
  }

  /**
   * Draw a key's strokes (those made with `fades`) at this share of their own strength: 1 as
   * they are, 0 not at all. Stays for the key until its strokes are gone. Cheap enough to be
   * called with every frame.
   */
  fade(key: string, share: number): void {
    if ((this.fades.get(key) ?? 1) === share) return;
    this.fades.set(key, share);
    for (const f of this.drawn) if (f.key === key) applyFade(f, share);
    for (const f of this.leaving) if (f.key === key) applyFade(f, share);
  }

  /**
   * A key's strokes (those made with `fades`) can be drawn: draped lines are built in the
   * background first.
   */
  ready(key: string): boolean {
    const mine = this.drawn.filter((f) => f.key === key);
    return (
      mine.length > 0 &&
      mine.every((f) => !('ready' in f.target) || (f.target as { ready: boolean }).ready)
    );
  }

  private dropOutgoing(): void {
    this.removeSwap?.();
    this.removeSwap = null;
    for (const p of this.outgoing) this.scene.groundPrimitives.remove(p);
    this.outgoing = [];
    if (this.outgoingPlain) this.collection.removeAll();
    this.outgoingPlain = false;
    this.leaving = [];
  }

  clear(): void {
    this.dropOutgoing();
    this.collection.removeAll();
    for (const p of this.ground) this.scene.groundPrimitives.remove(p);
    this.ground = [];
    this.drawn = [];
    this.fades.clear();
  }

  destroy(): void {
    this.clear();
    this.scene.primitives.remove(this.collection);
  }
}

function ringPositions(ring: Ring): Cesium.Cartesian3[] {
  const flat: number[] = [];
  for (const [lon, lat] of ring) flat.push(lon!, lat!);
  return Cesium.Cartesian3.fromDegreesArray(flat);
}

function polygons(g: PolyGeom): Ring[][] {
  return g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
}

function ringArea(ring: Ring): number {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++)
    a += ring[i]![0]! * ring[i + 1]![1]! - ring[i + 1]![0]! * ring[i]![1]!;
  return Math.abs(a / 2);
}

/** Label points by polygon, kept while its geometry lives (sets come back on every redraw). */
const labelPoints = new WeakMap<Ring[], LonLat>();

/**
 * Where a part's name goes: its pole of inaccessibility — inside it and well away from its
 * edges whatever its shape (the mean of its vertices fell in the sea for Norway, Croatia or
 * Cuba, and outside a country's own outline for others).
 */
function labelAt(poly: Ring[]): LonLat {
  let at = labelPoints.get(poly);
  if (!at) {
    at = poleOfInaccessibility(poly as unknown as Poly, 5);
    labelPoints.set(poly, at);
  }
  return at;
}

/**
 * A polyline owns (and destroys) its material, so each polyline gets a fresh instance.
 * PolylineCollection batches by material type + uniforms, so this costs no extra draw calls.
 */
function borderMaterial(c: Certainty): Cesium.Material {
  const dash = (color: Cesium.Color, dashLength: number, pattern?: number) =>
    Cesium.Material.fromType('PolylineDash', {
      color,
      gapColor: Cesium.Color.TRANSPARENT,
      dashLength,
      ...(pattern ? { dashPattern: pattern } : {}),
    });
  switch (c) {
    case 'CERTAIN':
      return Cesium.Material.fromType('Color', { color: COLORS.borderCertain });
    case 'DISPUTED':
      return dash(COLORS.borderDisputed, 10);
    case 'RECONSTRUCTED':
      return dash(COLORS.borderReconstructed, 6, 0xf0f0);
    default:
      return dash(COLORS.borderApprox, 14);
  }
}

/** A name fixed to a point of the globe. */
interface NameAt {
  text: string;
  position: Cesium.Cartesian3;
}

// Asked with every frame (names are drawn, and place names step aside from them): no garbage.
const nameScratch = {
  window: new Cesium.Cartesian2(),
  normal: new Cesium.Cartesian3(),
  toCamera: new Cesium.Cartesian3(),
};

/** Where a point of the globe is on screen (CSS px) — null on the far side of the globe. */
function onScreen(scene: Cesium.Scene, position: Cesium.Cartesian3): Cesium.Cartesian2 | null {
  const n = scene.globe.ellipsoid.geodeticSurfaceNormal(position, nameScratch.normal);
  const toCamera = Cesium.Cartesian3.subtract(
    scene.camera.positionWC,
    position,
    nameScratch.toCamera,
  );
  if (Cesium.Cartesian3.dot(toCamera, n) <= 0) return null;
  return (
    Cesium.SceneTransforms.worldToWindowCoordinates(scene, position, nameScratch.window) ?? null
  );
}

/** 1 up to `near` metres from the camera, falling to 0 at `far`: names thin out from orbit. */
function nearness(
  scene: Cesium.Scene,
  position: Cesium.Cartesian3,
  near: number,
  far: number,
): number {
  const distance = Cesium.Cartesian3.distance(scene.camera.positionWC, position);
  return Math.min(1, Math.max(0, (far - distance) / (far - near)));
}

/** Names this far outside the frame are still drawn (their text may reach into it), CSS px. */
const NAME_MARGIN = 200;
const inFrame = (w: Cesium.Cartesian2, f: { width: number; height: number }) =>
  w.x > -NAME_MARGIN &&
  w.x < f.width + NAME_MARGIN &&
  w.y > -NAME_MARGIN &&
  w.y < f.height + NAME_MARGIN;

/** Country names: small, a little see-through, with a dark edge; gone from far out. */
const COUNTRY_STYLE = textStyle({
  size: 10.5,
  fill: 'rgba(248, 250, 252, 0.85)',
  halo: 'rgba(0, 0, 0, 0.7)',
  haloWidth: 3,
  grade: 200,
});
const COUNTRY_NEAR = 2.0e6;
const COUNTRY_FAR = 1.4e7;

/** A country's name, and where it is on screen as last painted. */
interface CountryName extends NameAt {
  /** Not written in the last frame: it gave way to an event or a larger country's name. */
  covered: boolean;
  box: Box;
  x: number;
  y: number;
  alpha: number;
}

export class BordersLayer {
  private lines: LineSet;
  private names: CountryName[] = [];
  /** The names in front and in the frame, as of the last frame (reused: no garbage). */
  private inView: CountryName[] = [];
  private fill: Cesium.Primitive | null = null;
  /**
   * What a country name gives way to — the events' markers and titles, where they are now. A
   * name half under an event's plate (they are drawn over it) read as a mistake.
   */
  keepClearOf: (() => Box[]) | null = null;
  stats = { polygons: 0, labels: 0 };

  /** `sprites`: the text layer's, for the names' widths on this screen. */
  constructor(
    private readonly scene: Cesium.Scene,
    private readonly sprites: TextSprites,
  ) {
    this.lines = new LineSet(scene);
  }

  clear(): void {
    this.lines.clear();
    this.names = [];
    this.inView = [];
    if (this.fill) {
      this.scene.primitives.remove(this.fill);
      this.fill = null;
    }
    this.stats = { polygons: 0, labels: 0 };
    this.scene.requestRender();
  }

  /**
   * `features` give fills, labels and (with `outlines`) the drawn border; `lines` are drawn as
   * well — modern borders pass Natural Earth land boundaries here and switch outlines off, so
   * coarse polygon coastlines are not drawn over the imagery.
   */
  setFeatures(
    features: BorderFeatureLike[],
    opts: {
      fills: boolean;
      labelBudget: number;
      outlines: boolean;
      lines?: BorderLineLike[];
      /** Explicit name labels (used instead of labels derived from the polygons). */
      labels?: BorderLabel[];
      clampToGround: boolean;
    },
  ): void {
    // Lines are not cleared here: LineSet.set keeps the current lines on screen until their
    // replacements are ready, so redraws (new date, camera move) never blank the borders.
    if (this.fill) {
      this.scene.primitives.remove(this.fill);
      this.fill = null;
    }
    const strokes: Stroke[] = [];
    const stroke = (points: number[][], certainty: Certainty) => {
      const positions = strokePositions(points);
      if (positions)
        strokes.push({
          positions,
          width: certainty === 'DISPUTED' ? 2 : 1.4,
          key: certainty,
          material: () => borderMaterial(certainty),
        });
    };
    for (const l of opts.lines ?? []) {
      const parts =
        l.geometry.type === 'LineString' ? [l.geometry.coordinates] : l.geometry.coordinates;
      for (const part of parts) stroke(part, l.properties.certainty);
    }
    const instances: Cesium.GeometryInstance[] = [];
    const labelCandidates: Array<{ name: string; area: number; lon: number; lat: number }> = [];
    let count = 0;
    for (const f of features) {
      for (const poly of polygons(f.geometry)) {
        const outer = poly[0];
        if (!outer || outer.length < 4) continue;
        count++;
        if (opts.outlines) stroke(outer, f.properties.certainty);
        const area = ringArea(outer);
        if (opts.fills && area > 0.05) {
          try {
            instances.push(
              new Cesium.GeometryInstance({
                geometry: new Cesium.PolygonGeometry({
                  polygonHierarchy: new Cesium.PolygonHierarchy(
                    ringPositions(outer),
                    poly.slice(1).map((h) => new Cesium.PolygonHierarchy(ringPositions(h))),
                  ),
                  height: 0,
                  granularity: Cesium.Math.RADIANS_PER_DEGREE * 2,
                  vertexFormat: Cesium.PerInstanceColorAppearance.VERTEX_FORMAT,
                }),
                attributes: {
                  color: Cesium.ColorGeometryInstanceAttribute.fromColor(
                    fillColor(f.properties.name, 0.13),
                  ),
                },
              }),
            );
          } catch {
            /* skip degenerate polygon */
          }
        }
        // A feature's name goes on its largest part (setLabels keeps one per name).
        const [lon, lat] = area >= LABEL_MIN_AREA ? labelAt(poly) : [outer[0]![0]!, outer[0]![1]!];
        labelCandidates.push({ name: f.properties.name, area, lon, lat });
      }
    }
    this.lines.set(strokes, opts.clampToGround);
    if (instances.length) {
      this.fill = new Cesium.Primitive({
        geometryInstances: instances,
        appearance: new Cesium.PerInstanceColorAppearance({
          translucent: true,
          closed: false,
          flat: true,
        }),
        asynchronous: true,
      });
      this.scene.primitives.add(this.fill);
    }
    this.setLabels(opts.labels ?? labelCandidates, opts.labelBudget);
    this.stats = { polygons: count, labels: this.names.length };
    this.scene.requestRender();
  }

  /**
   * Where country names sit on screen now (for names placed after them: place names). Names
   * on the far side of the globe, or faded out from this far, take nothing.
   */
  labelRects(): Box[] {
    const out: Box[] = [];
    for (const n of this.names) {
      if (nearness(this.scene, n.position, COUNTRY_NEAR, COUNTRY_FAR) < 0.05) continue;
      const w = onScreen(this.scene, n.position);
      if (w) out.push(this.box(n.text, w));
    }
    return out;
  }

  /**
   * The names written on screen as last painted, and where (labelCheck): not behind the globe,
   * faded out or given way to an event or another name.
   */
  drawnNames(): Array<Box & { text: string }> {
    const out: Array<Box & { text: string }> = [];
    const canvas = this.scene.canvas;
    const frame = { width: canvas.clientWidth, height: canvas.clientHeight };
    for (const n of this.names) {
      if (n.covered || nearness(this.scene, n.position, COUNTRY_NEAR, COUNTRY_FAR) < 0.02) continue;
      const w = onScreen(this.scene, n.position);
      if (w && inFrame(w, frame)) out.push({ text: n.text, ...this.box(n.text, w) });
    }
    return out;
  }

  /** A name's box for a point on screen: centred on it, standing on it. */
  private box(text: string, w: Cesium.Cartesian2): Box {
    const width = this.sprites.measure(text, COUNTRY_STYLE) + 8;
    return { x: w.x - width / 2, y: w.y - 10, width, height: 18 };
  }

  /**
   * Replace only the names (cheap; lines and fills are untouched): one per country and one per
   * spot, the largest countries first (countryNames) — and on screen, the most land first
   * (claimOrder), as the names that run into those before them give way.
   */
  setLabels(candidates: BorderLabel[], budget: number): void {
    this.names = claimOrder(countryNames(candidates, budget)).map((c) => ({
      text: c.name,
      position: Cesium.Cartesian3.fromDegrees(c.lon, c.lat),
      covered: false,
      box: { x: 0, y: 0, width: 0, height: 0 },
      x: 0,
      y: 0,
      alpha: 0,
    }));
    this.inView = [];
    this.stats = { ...this.stats, labels: this.names.length };
    this.scene.requestRender();
  }

  /**
   * The names, with every frame of the globe: centred on their point, standing on it — except
   * under an event, or over the name of a larger country written first (giveWay: a name that
   * gave way needs a little more room to come back than it needed to stay, so it does not
   * flicker on the edge).
   */
  paint(f: OverlayFrame): void {
    if (this.names.length === 0) return;
    const inView = this.inView;
    inView.length = 0;
    for (const n of this.names) {
      n.alpha = nearness(this.scene, n.position, COUNTRY_NEAR, COUNTRY_FAR);
      if (n.alpha < 0.02) continue;
      const w = onScreen(this.scene, n.position);
      if (!w || !inFrame(w, f)) continue;
      n.x = w.x;
      n.y = w.y;
      n.box = this.box(n.text, w);
      inView.push(n);
    }
    giveWay(inView, this.keepClearOf?.() ?? []);
    for (const n of inView) {
      if (n.covered) continue;
      const sprite = f.sprites.get(n.text, COUNTRY_STYLE);
      if (!sprite) continue;
      f.ctx.globalAlpha = n.alpha;
      paintSprite(
        f.ctx,
        sprite,
        Math.round(n.x * f.sx),
        Math.round(n.y * f.sy),
        'center',
        'baseline',
      );
    }
  }

  destroy(): void {
    this.clear();
    this.lines.destroy();
  }
}

const glow = (glowPower: number) => () =>
  Cesium.Material.fromType('PolylineGlow', {
    color: COLORS.highlight,
    glowPower,
    taperPower: 1,
  });

/**
 * A highlighted country (the assistant's highlight_region): its outline, draped on the terrain
 * when 3D terrain is on and the camera is close, so it stays on the real border as the view
 * tilts and zooms.
 */
export type HighlightGeometry = PolyGeom | { type: 'MultiLineString'; coordinates: Ring[] };
export class HighlightLayer {
  private lines: LineSet;
  private geometry: HighlightGeometry | null = null;
  private clamp = false;
  constructor(scene: Cesium.Scene) {
    this.lines = new LineSet(scene);
  }
  set(geometry: HighlightGeometry | null, clampToGround = this.clamp): void {
    this.geometry = geometry;
    this.clamp = clampToGround;
    const strokes: Stroke[] = [];
    if (geometry)
      for (const part of geometry.type === 'MultiLineString'
        ? geometry.coordinates
        : polygons(geometry).map((poly) => poly[0])) {
        const positions = part ? strokePositions(part) : null;
        if (positions)
          strokes.push({ positions, width: 6, key: 'highlight', material: glow(0.25) });
      }
    this.lines.set(strokes, clampToGround);
  }
  setClampToGround(v: boolean): void {
    if (v !== this.clamp && this.geometry) this.set(this.geometry, v);
    this.clamp = v;
  }
}

/** A place to mark: a city, a point (a peak) or a shape (river course, coast or outline). */
export interface PlaceMarkDraw {
  /** Tells marks apart from one drawing to the next, so a city's fade carries on. */
  id: string;
  name: string;
  /** Where its name goes. */
  lon: number;
  lat: number;
  /** River reaches (open) or outlines (closed rings), as [lon, lat] points. */
  lines: number[][][];
  closed: boolean;
  /** A peak, or a place without a shape: a ring at the place. */
  point: boolean;
  /**
   * A city: a pin at the place — or, with `boundary` (its limits, as lines of [lon, lat]:
   * closed rings, or open where limits far out at sea were left out), the limits when the view
   * is close enough to see them and the pin from further out, one turning into the other in
   * between (cityMark.ts).
   */
  pin?: boolean;
  boundary?: number[][][] | null;
}

/** A marked place's name: white with a firm dark edge, a size above the other names. */
const MARK_STYLE = textStyle({
  size: 13,
  fill: '#ffffff',
  halo: 'rgba(5, 7, 11, 0.85)',
  haloWidth: 3.5,
  grade: 200,
});
/** The baseline of a ringed point's name, above the point (the ring is 10 px in radius). */
const MARK_LIFT = 17;
/** The pin: the highlight's white with the dark edge the names have. */
const PIN_FILL = COLORS.highlight.toCssColorString();
const PIN_EDGE = 'rgba(5, 7, 11, 0.9)';
/** Still growing as it comes: the pin at no strength is this share of its size. */
const PIN_SMALL = 0.8;
/** How long the globe keeps drawing frames while a city's draped limits are being built. */
const BUILD_WAIT_MS = 8_000;

/** A marked city as it is drawn now. */
interface CityMark {
  id: string;
  text: string;
  /** The city itself: the pin's tip, and the name. */
  position: Cesium.Cartesian3;
  /** Round its limits — how wide they are on screen decides pin or limits. Null: no limits. */
  sphere: Cesium.BoundingSphere | null;
  /** Its limits have been drawable at least once (draped lines are built in the background). */
  drawn: boolean;
  /** When its limits came (performance clock): frames are asked for only so long after. */
  arrived: number;
  /** When its limits became drawable (performance clock), while they fade in; null once in. */
  since: number | null;
  /** In this frame: how much of the mark is its limits (0: the pin alone)… */
  limits: number;
  /** …and how wide they are on screen, CSS px. */
  widthPx: number | null;
  /** As last painted: the pin's strength (0: none) and its tip, CSS px. */
  painted: number;
  tip: { x: number; y: number } | null;
}

const cityKey = (id: string) => `city:${id}`;

/** Something that can be drawn as a line on the globe: three different points of it at least. */
function isLine(line: number[][]): boolean {
  const seen = new Set<string>();
  for (const p of line) {
    const [lon, lat] = p;
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return false;
    if (Math.abs(lon!) > 180 || Math.abs(lat!) > 90) return false;
    seen.add(`${lon},${lat}`);
  }
  return seen.size >= 3;
}

/** The vertical field of view, also where this Cesium does not say it. */
function verticalFov(scene: Cesium.Scene): number {
  const frustum = scene.camera.frustum as { fovy?: number; fov?: number };
  if (typeof frustum.fovy === 'number' && frustum.fovy > 0) return frustum.fovy;
  const fov = typeof frustum.fov === 'number' ? frustum.fov : Cesium.Math.toRadians(60);
  const aspect = scene.canvas.clientWidth / Math.max(1, scene.canvas.clientHeight);
  return aspect <= 1 ? fov : 2 * Math.atan(Math.tan(fov / 2) / aspect);
}

/**
 * A marked place (the assistant's highlight_place): a river traced along its course, a lake,
 * sea, desert or range outlined, a peak ringed, a city outlined along its limits or pinned —
 * with its name. Lines are draped on the terrain when 3D terrain is on and the camera is close
 * (as borders are), so the mark stays on the real river, coast or city limit while the view
 * moves.
 */
export class PlaceMarkLayer {
  private lines: LineSet;
  private points = new Cesium.PointPrimitiveCollection();
  private marks: PlaceMarkDraw[] = [];
  /** The marks' names: above a ringed point, or centred on a traced or outlined place. */
  private names: Array<NameAt & { point: boolean }> = [];
  private cities: CityMark[] = [];
  private clamp = false;
  /** Limits that arrive are simply there (no fading in). */
  reducedMotion = false;
  /**
   * A city's limits have come in fully (its name now sits on the city, its pin is gone): what
   * was placed round the pin is placed again.
   */
  onSettled: (() => void) | null = null;

  /** `sprites`: the text layer's, for the names' widths on this screen. */
  constructor(
    private readonly scene: Cesium.Scene,
    private readonly sprites: TextSprites,
  ) {
    this.lines = new LineSet(scene);
    scene.primitives.add(this.points);
  }

  set(marks: PlaceMarkDraw[], clampToGround = this.clamp): void {
    this.marks = marks;
    this.clamp = clampToGround;
    this.points.removeAll();
    this.names = [];
    const before = new Map(this.cities.map((c) => [c.id, c]));
    this.cities = [];
    const strokes: Stroke[] = [];
    for (const mark of marks) {
      if (mark.pin) {
        this.cities.push(this.city(mark, before.get(mark.id), strokes));
        continue;
      }
      for (const line of mark.lines) {
        const pts = mark.closed && line.length > 2 ? [...line, line[0]!] : line;
        const positions = strokePositions(pts);
        if (positions)
          strokes.push({
            positions,
            width: mark.closed ? 5 : 6,
            key: mark.closed ? 'mark-area' : 'mark-river',
            material: glow(mark.closed ? 0.25 : 0.3),
          });
      }
      this.drawPointAndName(mark, mark.lines.length > 0);
    }
    this.lines.set(strokes, clampToGround);
    // The new lines at their strength for this view, from their first frame.
    this.update();
    this.scene.requestRender();
  }

  /** A city's mark: its limits as strokes (drawn like a highlighted country's), and its state. */
  private city(mark: PlaceMarkDraw, before: CityMark | undefined, strokes: Stroke[]): CityMark {
    const points: Cesium.Cartesian3[] = [];
    for (const line of mark.boundary ?? []) {
      // Drawn as it comes (never closed here: an open line is open on purpose) — if it is a
      // line at all: numbers on the globe, three different points at least.
      if (!isLine(line)) continue;
      const positions = strokePositions(line);
      if (!positions) continue;
      strokes.push({
        positions,
        width: 5,
        key: cityKey(mark.id),
        material: glow(0.25),
        fades: true,
      });
      for (const p of positions) points.push(p);
    }
    const sphere = points.length ? Cesium.BoundingSphere.fromPoints(points) : null;
    // Limits that were there already stay as they are; new ones fade in.
    const had = !!sphere && !!before?.sphere;
    return {
      id: mark.id,
      text: mark.name,
      position: Cesium.Cartesian3.fromDegrees(mark.lon, mark.lat),
      sphere,
      drawn: had && before!.drawn,
      arrived: had ? before!.arrived : performance.now(),
      since: !sphere ? null : had ? before!.since : this.reducedMotion ? null : performance.now(),
      limits: had ? before!.limits : 0,
      widthPx: null,
      painted: 0,
      tip: null,
    };
  }

  private drawPointAndName(mark: PlaceMarkDraw, hasLines: boolean): void {
    const at = Cesium.Cartesian3.fromDegrees(mark.lon, mark.lat);
    if (mark.point || !hasLines) {
      this.points.add({
        position: at,
        pixelSize: 20,
        color: Cesium.Color.TRANSPARENT,
        outlineColor: COLORS.highlight,
        outlineWidth: 2,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      });
      this.points.add({
        position: at,
        pixelSize: 6,
        color: COLORS.highlight,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      });
    }
    this.names.push({ text: mark.name, position: at, point: mark.point });
  }

  setClampToGround(v: boolean): void {
    if (v !== this.clamp && this.marks.length) this.set(this.marks, v);
    this.clamp = v;
  }

  /**
   * With every frame, before anything is drawn: how much of each city's mark is its limits in
   * this view — by their width on screen — and the limits drawn that strongly. The pin and the
   * name (paint) take the rest.
   */
  update(): void {
    if (this.cities.length === 0) return;
    const scene = this.scene;
    const height = scene.canvas.clientHeight;
    const fovy = verticalFov(scene);
    const now = performance.now();
    let fading = false;
    let settled = false;
    for (const c of this.cities) {
      if (!c.sphere) continue;
      const wasIn = c.drawn && c.since === null;
      const distance = Cesium.Cartesian3.distance(scene.camera.positionWC, c.sphere.center);
      c.widthPx = widthOnScreen(c.sphere.radius, distance, fovy, height);
      // Until the limits can be drawn the pin stays; their fade starts when they can.
      if (!c.drawn) {
        c.drawn = this.lines.ready(cityKey(c.id));
        if (c.since !== null) c.since = now;
      }
      const there = c.drawn ? appeared(c.since, now) : 0;
      if (there >= 1) c.since = null;
      // Frames for the fade — and, for a while, for limits still being built (if they never
      // come, the pin simply stays; the globe is not kept drawing for them).
      else if (c.drawn || now - c.arrived < BUILD_WAIT_MS) fading = true;
      c.limits = limitsShare(c.widthPx) * there;
      this.lines.fade(cityKey(c.id), c.limits);
      if (!wasIn && c.drawn && c.since === null) settled = true;
    }
    if (settled) this.onSettled?.();
    // Limits fading in need frames of their own (the globe draws only when something changes).
    if (fading) scene.requestRender();
  }

  /**
   * Where a city's name is centred: above the pin — and above limits too small to hold it —
   * or, once the limits are wide enough, on the city itself.
   */
  private cityNameY(c: CityMark, y: number): number {
    return y - PIN_NAME_RISE * this.nameRiseOf(c);
  }

  private nameRiseOf(c: CityMark): number {
    return nameRise(c.sphere ? c.widthPx : null, 1 - c.limits);
  }

  /** The marks' names, rings and pins on screen (nothing else is placed over them). */
  rects(): Box[] {
    const out: Box[] = [];
    for (const n of this.names) {
      const w = onScreen(this.scene, n.position);
      if (!w) continue;
      const width = this.sprites.measure(n.text, MARK_STYLE) + 12;
      const top = n.point ? w.y - 34 : w.y - 11;
      out.push({ x: w.x - width / 2, y: top, width, height: n.point ? 46 : 22 });
    }
    for (const c of this.cities) {
      const w = onScreen(this.scene, c.position);
      if (!w) continue;
      const width = this.sprites.measure(c.text, MARK_STYLE) + 12;
      out.push({ x: w.x - width / 2, y: this.cityNameY(c, w.y) - 11, width, height: 22 });
      // The city's own point: under the pin, or left free while the name stands above it —
      // taken either way, so the globe's own name for the city is not put there as well.
      if (c.limits < 0.95 || this.nameRiseOf(c) > 0.05)
        out.push({
          x: w.x - PIN.head - 3,
          y: w.y - PIN_HEIGHT - 3,
          width: (PIN.head + 3) * 2,
          height: PIN_HEIGHT + 6,
        });
    }
    return out;
  }

  /** The names and the cities' pins, with every frame of the globe. */
  paint(f: OverlayFrame): void {
    for (const n of this.names) {
      const w = onScreen(this.scene, n.position);
      if (!w || !inFrame(w, f)) continue;
      const sprite = f.sprites.get(n.text, MARK_STYLE);
      if (!sprite) continue;
      const x = Math.round(w.x * f.sx);
      const y = Math.round(w.y * f.sy);
      // Over a ringed point the name stands clear above the ring.
      if (n.point)
        paintSprite(f.ctx, sprite, x, y - Math.round(MARK_LIFT * f.dpr), 'center', 'baseline');
      else paintSprite(f.ctx, sprite, x, y, 'center');
    }
    for (const c of this.cities) {
      c.painted = 0;
      c.tip = null;
      const w = onScreen(this.scene, c.position);
      if (!w || !inFrame(w, f)) continue;
      const x = Math.round(w.x * f.sx);
      const y = Math.round(w.y * f.sy);
      const pin = 1 - c.limits;
      if (pin > FADED_OUT) {
        this.paintPin(f, x, y, pin);
        c.painted = pin;
        c.tip = { x: w.x, y: w.y };
      }
      const sprite = f.sprites.get(c.text, MARK_STYLE);
      if (!sprite) continue;
      f.ctx.globalAlpha = 1;
      paintSprite(f.ctx, sprite, x, Math.round(this.cityNameY(c, w.y) * f.sy), 'center');
    }
  }

  /** The pin, its tip on the city: as strong as the mark is a pin, and growing as it comes. */
  private paintPin(f: OverlayFrame, x: number, y: number, strength: number): void {
    const { ctx, dpr } = f;
    const unit = dpr * (PIN_SMALL + (1 - PIN_SMALL) * strength);
    ctx.globalAlpha = strength;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, Math.round(1.5 * dpr));
    tracePin(ctx, x, y, unit);
    ctx.fillStyle = PIN_FILL;
    ctx.fill();
    ctx.strokeStyle = PIN_EDGE;
    ctx.stroke();
    tracePinDot(ctx, x, y, unit);
    ctx.fillStyle = PIN_EDGE;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /**
   * The marked cities as they are drawn now: how much of each is its limits (the rest is the
   * pin) and how wide the limits are on screen. For diagnostics and tests.
   */
  cityStates(): Array<{
    id: string;
    name: string;
    hasLimits: boolean;
    limits: number;
    /** The pin's strength as last painted (0: not painted at all)… */
    pin: number;
    /** …and where its tip was, CSS px from the globe's top-left corner. */
    pinAt: { x: number; y: number } | null;
    widthPx: number | null;
    onScreen: boolean;
  }> {
    return this.cities.map((c) => ({
      id: c.id,
      name: c.text,
      hasLimits: !!c.sphere,
      limits: c.limits,
      pin: c.painted,
      pinAt: c.tip,
      widthPx: c.widthPx,
      onScreen: !!onScreen(this.scene, c.position),
    }));
  }
}

/** Glowing outline for a selected country: flat coordinate arrays [lon, lat, lon, lat, …]. */
export class OutlineLayer {
  private lines = new Cesium.PolylineCollection();
  constructor(private readonly scene: Cesium.Scene) {
    scene.primitives.add(this.lines);
  }
  set(parts: number[][] | null): void {
    this.lines.removeAll();
    for (const flat of parts ?? []) {
      if (flat.length < 4) continue;
      this.lines.add({
        positions: Cesium.Cartesian3.fromDegreesArray(flat),
        width: 5,
        material: Cesium.Material.fromType('PolylineGlow', {
          color: COLORS.highlight,
          glowPower: 0.3,
          taperPower: 1,
        }),
      });
    }
    this.scene.requestRender();
  }
}

/** A frontline's name: white on a plate of the line's colour, just above the line. */
const FRONT_STYLE = textStyle({ size: 11.5, fill: '#ffffff' });
const FRONT_PLATE = COLORS.frontline.withAlpha(0.8).toCssColorString();
/** Names only once zoomed in: from orbit, neighbouring lines' names pile up. */
const FRONT_NEAR = 3.0e6;
const FRONT_FAR = 7.0e6;
/** A war's front (reconstructed day by day) spans a continent: its name shows from further out. */
const WAR_FRONT_NEAR = 7.0e6;
const WAR_FRONT_FAR = 1.3e7;
/** The plate, from the line's middle point: its top, height and the room round the text. */
const FRONT_TOP = -28;
const FRONT_HEIGHT = 20;
const FRONT_PAD = 7;

/**
 * A front's name plate on screen (CSS px) for the name's point at `x`, `y`: where
 * FrontlineLayer.paint draws it, give or take the rounding to whole device pixels.
 */
function frontPlate(x: number, y: number, textWidth: number): Box {
  return {
    x: x - FRONT_PAD,
    y: y + FRONT_TOP,
    width: textWidth + FRONT_PAD * 2,
    height: FRONT_HEIGHT,
  };
}

export class FrontlineLayer {
  private lines: LineSet;
  private names: (NameAt & { near: number; far: number })[] = [];
  stats = { lines: 0 };
  /** `sprites`: the text layer's, for the names' widths on this screen. */
  constructor(
    private readonly scene: Cesium.Scene,
    private readonly sprites: TextSprites,
  ) {
    this.lines = new LineSet(scene);
  }
  set(lines: Frontline[], clampToGround: boolean): void {
    this.names = [];
    const strokes: Stroke[] = [];
    for (const f of lines) {
      const parts =
        f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
      const solid = f.certainty === 'CERTAIN' || f.certainty === 'RECONSTRUCTED';
      const material = () =>
        solid
          ? Cesium.Material.fromType('Color', { color: COLORS.frontline })
          : Cesium.Material.fromType('PolylineDash', { color: COLORS.frontline, dashLength: 12 });
      for (const part of parts) {
        const positions = strokePositions(part);
        if (positions)
          strokes.push({ positions, width: 3, key: solid ? 'solid' : 'dash', material });
      }
      // Label the longest part, at its middle vertex.
      const longest = [...parts].sort((a, b) => b.length - a.length)[0];
      const first = longest?.[Math.floor(longest.length / 2)];
      // A war's front (reconstructed day by day) spans a continent: its name shows from
      // further out than a ceasefire line's.
      const front = f.certainty === 'RECONSTRUCTED';
      if (first)
        this.names.push({
          text: f.name,
          position: Cesium.Cartesian3.fromDegrees(first[0]!, first[1]!),
          near: front ? WAR_FRONT_NEAR : FRONT_NEAR,
          far: front ? WAR_FRONT_FAR : FRONT_FAR,
        });
    }
    this.lines.set(strokes, clampToGround);
    this.stats = { lines: lines.length };
    this.scene.requestRender();
  }

  /**
   * Where the names' plates sit on screen now, for the place names, which are written under
   * them and keep clear of them (a plate hid the city or the mountains it lay on). Names on the
   * far side of the globe, or faded out from this far, take nothing.
   */
  labelRects(): Box[] {
    const out: Box[] = [];
    for (const n of this.names) {
      if (nearness(this.scene, n.position, n.near, n.far) < 0.05) continue;
      const w = onScreen(this.scene, n.position);
      if (w) out.push(frontPlate(w.x, w.y, this.sprites.measure(n.text, FRONT_STYLE)));
    }
    return out;
  }

  /** The names, with every frame of the globe. */
  paint(f: OverlayFrame): void {
    const { ctx, dpr } = f;
    for (const n of this.names) {
      const alpha = nearness(this.scene, n.position, n.near, n.far);
      if (alpha < 0.02) continue;
      const w = onScreen(this.scene, n.position);
      if (!w || !inFrame(w, f)) continue;
      const sprite = f.sprites.get(n.text, FRONT_STYLE);
      if (!sprite) continue;
      const x = Math.round(w.x * f.sx);
      const top = Math.round(w.y * f.sy) + Math.round(FRONT_TOP * dpr);
      const pad = Math.round(FRONT_PAD * dpr);
      const height = Math.round(FRONT_HEIGHT * dpr);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = FRONT_PLATE;
      ctx.fillRect(x - pad, top, sprite.w + pad * 2, height);
      paintSprite(ctx, sprite, x, top + Math.round(height / 2), 'left');
    }
  }
}
