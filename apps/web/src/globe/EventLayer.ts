/**
 * Event markers drawn with a Cesium primitive collection (PointPrimitiveCollection) — far
 * cheaper than Entities for hundreds of markers — and their text (cluster counts, event titles)
 * on the text layer over the globe (TextOverlay), where it is sharp on any screen. The text
 * used to be Cesium labels: soft on a screen with one pixel per CSS pixel, and softer whenever
 * the globe's resolution went down.
 *
 * Smoothness rules (markers used to flicker while the camera moved):
 *  - Clusters are anchored to the map (clustering.ts), so panning never regroups them; they
 *    are rebuilt only when the zoom crosses a level, or the events / selection change — and
 *    then only the clusters that actually changed are replaced.
 *  - Every frame only toggles visibility for markers behind the globe; nothing is recreated.
 *  - Titles are re-placed (without overlaps) when the camera settles, not while it moves; in
 *    between each travels with its marker.
 */
import * as Cesium from 'cesium';
import type { EventSummary } from '@worldlens/shared';
import {
  atOnePlace,
  clearOfMarkers,
  clusterGeo,
  clusterLevel,
  placeLabels,
  type MarkerBox,
} from './clustering';
import type { Rect } from './placeNames';
import { COLORS, eventColor } from './styles';
import type { OverlayFrame } from './TextOverlay';
import { paintSprite, textStyle, type TextSprites } from './textSprites';

export type PickId =
  | { kind: 'event'; id: string }
  | {
      kind: 'cluster';
      ids: string[];
      lat: number;
      lon: number;
      /** All members at one spot: zooming cannot separate them, so a click lists them. */
      samePlace: boolean;
    };

export interface EventLayerSettings {
  maxEvents: number;
  maxLabels: number;
  clusterCellPx: number;
  labels: boolean;
}

interface Title {
  text: string;
  /** Which side of the marker it sits on (flips near the screen edge). */
  side: 'left' | 'right';
  /** Its plate, from the marker: how far its left edge is, and how wide it is (CSS px). */
  dx: number;
  width: number;
}

interface Drawn {
  signature: string;
  ids: string[];
  position: Cesium.Cartesian3;
  point: Cesium.PointPrimitive;
  /** Member count on clusters. */
  count: string | null;
  /** Event title on single markers (only when placed). */
  title: Title | null;
  visible: boolean;
}

const scratchNormal = new Cesium.Cartesian3();
const scratchDiff = new Cesium.Cartesian3();
const scratchWin = new Cesium.Cartesian2();
const TITLE_CHARS = 42;

/** A title: light text on a dark, see-through plate beside its marker. */
const TITLE_STYLE = textStyle({ size: 12, fill: COLORS.label.toCssColorString() });
const TITLE_PLATE = COLORS.labelBg.toCssColorString();
/** The plate starts this far from the marker's centre, and pads its text by this much. */
const TITLE_GAP = 5;
const TITLE_PAD = 7;
/** The plate, from the marker's centre line: its top and its height (the box kept free is 22). */
const TITLE_TOP = -11;
const TITLE_HEIGHT = 20;
/** A cluster's count, dark on its light disc. */
const COUNT_STYLE = textStyle({ size: 11.5, weight: 500, fill: '#0b1220', fit: 'cap' });
/** Titles of markers this far outside the frame are still drawn (they may reach into it). */
const MARGIN = 420;

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

export class EventLayer {
  private points = new Cesium.PointPrimitiveCollection();
  private events: EventSummary[] = [];
  private offFront?: ReadonlySet<string>;
  private byId = new Map<string, EventSummary>();
  private positions = new Map<string, Cesium.Cartesian3>();
  private selectedId: string | null = null;
  private settings: EventLayerSettings = {
    maxEvents: 400,
    maxLabels: 40,
    clusterCellPx: 60,
    labels: true,
  };
  private visible = true;
  private level: number | null = null;
  private drawn = new Map<string, Drawn>();
  /** Called after every re-placement of titles (the place names follow). */
  onRelabel: (() => void) | null = null;
  /**
   * What a title keeps clear of besides the panels: the marked place's name and pin, where
   * they are now (CSS px). A title that would cover one goes to the marker's other side, or
   * is left out.
   */
  keepClearOf: (() => Rect[]) | null = null;
  stats = { visibleEvents: 0, visibleLabels: 0, clusters: 0 };

  /** `sprites`: the text layer's, for the titles' widths on this screen. */
  constructor(
    private readonly scene: Cesium.Scene,
    private readonly sprites: TextSprites,
  ) {
    window.addEventListener('worldlens:chrome', () => this.relabel());
    scene.primitives.add(this.points);
  }

  destroy(): void {
    this.scene.primitives.remove(this.points);
  }

  setEvents(events: EventSummary[], offFront?: ReadonlySet<string>): void {
    this.offFront = offFront;
    this.events = [...events].sort((a, b) => b.importance - a.importance);
    this.byId = new Map(this.events.map((e) => [e.id, e]));
    this.positions = new Map(
      this.events.map((e) => [
        e.id,
        this.positions.get(e.id) ??
          Cesium.Cartesian3.fromDegrees(e.location.lon, e.location.lat, 0),
      ]),
    );
    this.recluster();
    this.relabel();
  }

  setSettings(s: Partial<EventLayerSettings>): void {
    const regroup =
      s.clusterCellPx !== undefined && s.clusterCellPx !== this.settings.clusterCellPx;
    this.settings = { ...this.settings, ...s };
    if (regroup) this.level = null;
    this.recluster();
    this.relabel();
  }

  setSelected(id: string | null): void {
    this.selectedId = id;
    this.recluster();
    this.relabel();
  }

  setVisible(v: boolean): void {
    if (v === this.visible) return;
    this.visible = v;
    this.points.show = v;
    // Nothing is clustered while hidden: without this, events switched off and on again
    // stayed away until the zoom next changed — and place names kept (or missed) their room.
    this.recluster();
    this.relabel();
  }

  /**
   * Every rendered frame: re-cluster only if the zoom moved to another level, and hide
   * markers that have gone behind the globe. Cheap — nothing is created or destroyed here
   * unless the level changed.
   */
  update(): void {
    if (!this.visible || this.events.length === 0) return;
    const level = clusterLevel(this.wantedCellDeg(), this.level);
    if (level !== this.level) {
      this.level = level;
      this.recluster();
      this.relabel();
      return;
    }
    this.cull();
  }

  /** Cluster cell, in degrees, that spans `clusterCellPx` pixels at the current zoom. */
  private wantedCellDeg(): number {
    const camera = this.scene.camera;
    const height = Math.max(1, camera.positionCartographic.height);
    const fovy = (camera.frustum as Cesium.PerspectiveFrustum).fovy ?? 1;
    const metresPerPixel =
      (2 * height * Math.tan(fovy / 2)) / Math.max(1, this.scene.canvas.clientHeight);
    return (metresPerPixel * this.settings.clusterCellPx) / 111_320;
  }

  /** Rebuild clusters for the current level, replacing only the ones that changed. */
  recluster(): void {
    if (this.level === null) this.level = clusterLevel(this.wantedCellDeg(), null);
    const shown = this.visible ? this.events.slice(0, this.settings.maxEvents) : [];
    const clusters = clusterGeo(
      shown.map((e) => ({
        id: e.id,
        lat: e.location.lat,
        lon: e.location.lon,
        weight:
          e.importance * 10 + (e.id === this.selectedId ? 1000 : 0) + (e.kind === 'news' ? 3 : 0),
      })),
      this.level,
    );
    const next = new Map<string, Drawn>();
    for (const c of clusters) {
      const signature = `${this.offFront?.has(c.representativeId) ?? false}|${c.ids.join(',')}|${c.ids.includes(this.selectedId ?? '') ? this.selectedId : ''}`;
      const existing = this.drawn.get(c.key);
      if (existing && existing.signature === signature) {
        next.set(c.key, existing);
        this.drawn.delete(c.key);
        continue;
      }
      next.set(c.key, this.create(c.ids, c.representativeId, signature));
    }
    for (const d of this.drawn.values()) this.remove(d);
    this.drawn = next;
    this.cull();
    this.scene.requestRender();
  }

  private create(ids: string[], repId: string, signature: string): Drawn {
    const rep = this.byId.get(repId)!;
    const position = this.positions.get(repId)!;
    const color = this.offFront?.has(repId) ? COLORS.offFront : eventColor(rep.kind, rep.category);
    if (ids.length === 1) {
      const selected = rep.id === this.selectedId;
      const point = this.points.add({
        position,
        pixelSize: selected ? 16 : 7 + rep.importance * 1.4,
        color: selected ? COLORS.selected : color,
        outlineColor: rep.isDemo ? COLORS.demoOutline : COLORS.outline,
        outlineWidth: rep.isDemo ? 2.5 : 1.5,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        id: { kind: 'event', id: rep.id } satisfies PickId,
      });
      return { signature, ids, position, point, count: null, title: null, visible: true };
    }
    const members = ids.map((id) => this.byId.get(id)!);
    const lat = members.reduce((s, e) => s + e.location.lat, 0) / members.length;
    const lon = members.reduce((s, e) => s + e.location.lon, 0) / members.length;
    const id: PickId = {
      kind: 'cluster',
      ids,
      lat,
      lon,
      samePlace: atOnePlace(members.map((e) => e.location)),
    };
    const point = this.points.add({
      position,
      pixelSize: Math.min(34, 14 + Math.log2(ids.length) * 5),
      color: COLORS.cluster,
      outlineColor: color,
      outlineWidth: 3,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
      id,
    });
    return {
      signature,
      ids,
      position,
      point,
      count: String(ids.length),
      title: null,
      visible: true,
    };
  }

  private remove(d: Drawn): void {
    this.points.remove(d.point);
  }

  /** Hide markers behind the globe (they draw on top of it otherwise). */
  private cull(): void {
    let changed = false;
    const camPos = this.scene.camera.positionWC;
    const ellipsoid = this.scene.globe.ellipsoid;
    let visibleEvents = 0;
    let clustersShown = 0;
    let labelsShown = 0;
    for (const d of this.drawn.values()) {
      const n = ellipsoid.geodeticSurfaceNormal(d.position, scratchNormal);
      const facing =
        Cesium.Cartesian3.dot(Cesium.Cartesian3.subtract(camPos, d.position, scratchDiff), n) > 0;
      if (facing !== d.visible) {
        changed = true;
        d.visible = facing;
        d.point.show = facing;
      }
      if (facing) {
        visibleEvents += d.ids.length;
        if (d.ids.length > 1) clustersShown++;
        if (d.title) labelsShown++;
      }
    }
    this.stats = { visibleEvents, visibleLabels: labelsShown, clusters: clustersShown };
    // Called every frame from preRender: only ask for another frame when something changed.
    if (changed) this.scene.requestRender();
  }

  /** Re-place event titles without overlaps. Called when the camera settles. */
  relabel(): void {
    const width = this.scene.canvas.clientWidth;
    const height = this.scene.canvas.clientHeight;
    // Keep labels clear of the chrome: the detached card on the right and the top dock.
    const wide = window.matchMedia('(min-width: 768px)').matches;
    const safe = {
      left: 8,
      top: 78,
      bottom: wide ? 128 : 196,
    };
    // Any open panel marks itself as an occluder; labels never sit behind glass.
    const occluders = [...document.querySelectorAll('[data-label-occluder]')]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => ({
        left: r.left - 10,
        right: r.right + 10,
        top: r.top - 10,
        bottom: r.bottom + 10,
      }));
    const frame = this.scene.canvas.getBoundingClientRect();
    for (const r of this.keepClearOf?.() ?? [])
      occluders.push({
        left: frame.left + r.x - 4,
        right: frame.left + r.x + r.width + 4,
        top: frame.top + r.y - 4,
        bottom: frame.top + r.y + r.height + 4,
      });
    const obscured = (x: number, y: number, w: number, h: number) =>
      occluders.some((o) => x < o.right && x + w > o.left && y < o.bottom && y + h > o.top);
    type Candidate = {
      id: string;
      x: number;
      y: number;
      width: number;
      height: number;
      weight: number;
    };
    const candidates: Candidate[] = [];
    const wanted = new Map<string, Title>();
    if (this.settings.labels) {
      // Every marker on screen — single events, battles and clusters: a title may sit beside
      // its own marker only, never across another one.
      const markers: MarkerBox[] = [];
      const single: Array<{ key: string; d: Drawn; x: number; y: number }> = [];
      for (const [key, d] of this.drawn) {
        if (!d.visible) continue;
        const w = Cesium.SceneTransforms.worldToWindowCoordinates(
          this.scene,
          d.position,
          scratchWin,
        );
        if (!w || w.x < 0 || w.y < 0 || w.x > width || w.y > height) continue;
        const size = d.point.pixelSize + 4;
        markers.push({ id: key, x: w.x - size / 2, y: w.y - size / 2, width: size, height: size });
        if (d.ids.length === 1 && w.y >= safe.top && w.y <= height - safe.bottom)
          single.push({ key, d, x: w.x, y: w.y });
      }
      for (const { key, d, x, y } of single) {
        const e = this.byId.get(d.ids[0]!)!;
        const roomRight = width - safe.left - (x + 14);
        const roomLeft = x - 14 - safe.left;
        const first: 'left' | 'right' =
          roomRight >= 120 || roomRight >= roomLeft ? 'right' : 'left';
        // The roomier side first; the other one when a neighbouring marker is in the way.
        for (const side of [first, first === 'right' ? 'left' : 'right'] as const) {
          const room = side === 'right' ? roomRight : roomLeft;
          // As many letters as the room holds: by a rule of thumb first, then by the text's
          // real width on this screen — the plate is exactly as wide as it is drawn, so what
          // is placed after it (other titles, place names) keeps clear of all of it.
          let chars = Math.min(TITLE_CHARS, e.title.length, Math.floor((room - 20) / 7.2));
          if (chars < 10) continue;
          const most =
            side === 'right' ? width - safe.left - (x + TITLE_GAP) : x - TITLE_GAP - safe.left;
          let text = truncate(e.title, chars);
          let plate = this.sprites.measure(text, TITLE_STYLE) + TITLE_PAD * 2;
          // Wide letters (capitals, other scripts) run past the rule of thumb.
          while (plate > most && chars > 10) {
            chars -= 2;
            text = truncate(e.title, chars);
            plate = this.sprites.measure(text, TITLE_STYLE) + TITLE_PAD * 2;
          }
          if (plate > most) continue;
          const dx = side === 'right' ? TITLE_GAP : -TITLE_GAP - plate;
          const box = { x: x + dx, y: y - 11, width: plate, height: 22 };
          if (obscured(box.x, box.y, box.width, box.height)) continue;
          if (!clearOfMarkers(box, key, markers)) continue;
          candidates.push({
            id: key,
            ...box,
            weight: e.importance + (e.id === this.selectedId ? 100 : 0),
          });
          wanted.set(key, { side, text, dx, width: plate });
          break;
        }
      }
    }
    const chosen = placeLabels(candidates, this.settings.maxLabels);
    for (const [key, d] of this.drawn) d.title = (chosen.has(key) && wanted.get(key)) || null;
    this.cull();
    this.scene.requestRender();
    this.onRelabel?.();
  }

  /**
   * The events' text, with every frame of the globe: a cluster's count on its disc, a title on
   * its plate beside its marker — where the markers are now, on whole device pixels.
   */
  paint(f: OverlayFrame): void {
    if (!this.visible) return;
    const { ctx, dpr } = f;
    for (const d of this.drawn.values()) {
      if (!d.visible || (d.count === null && !d.title)) continue;
      const w = Cesium.SceneTransforms.worldToWindowCoordinates(this.scene, d.position, scratchWin);
      if (!w || w.x < -MARGIN || w.x > f.width + MARGIN || w.y < -40 || w.y > f.height + 40)
        continue;
      const x = Math.round(w.x * f.sx);
      const y = Math.round(w.y * f.sy);
      if (d.count !== null) {
        const sprite = f.sprites.get(d.count, COUNT_STYLE);
        if (sprite) paintSprite(ctx, sprite, x, y, 'center');
      }
      if (d.title) {
        const left = x + Math.round(d.title.dx * dpr);
        ctx.fillStyle = TITLE_PLATE;
        ctx.fillRect(
          left,
          y + Math.round(TITLE_TOP * dpr),
          Math.round(d.title.width * dpr),
          Math.round(TITLE_HEIGHT * dpr),
        );
        const sprite = f.sprites.get(d.title.text, TITLE_STYLE);
        if (sprite)
          paintSprite(
            ctx,
            sprite,
            left + Math.round(TITLE_PAD * dpr),
            y + Math.round((TITLE_TOP + TITLE_HEIGHT / 2) * dpr),
            'left',
          );
      }
    }
  }

  /** The titles on screen now: whose they are, what they say and where their plates are. */
  titles(): Array<Rect & { id: string; text: string }> {
    const out: Array<Rect & { id: string; text: string }> = [];
    if (!this.visible) return out;
    for (const d of this.drawn.values()) {
      if (!d.visible || !d.title) continue;
      const w = Cesium.SceneTransforms.worldToWindowCoordinates(this.scene, d.position, scratchWin);
      if (!w) continue;
      out.push({
        id: d.ids[0]!,
        text: d.title.text,
        x: w.x + d.title.dx,
        y: w.y + TITLE_TOP,
        width: d.title.width,
        height: TITLE_HEIGHT,
      });
    }
    return out;
  }

  /**
   * The event whose title is at a point of the globe's frame (CSS px): titles are not part of
   * the 3D picture, so a click on one is found here.
   */
  titleAt(x: number, y: number): PickId | null {
    const hit = this.titles().find(
      (t) => x >= t.x && x <= t.x + t.width && y >= t.y && y <= t.y + t.height,
    );
    return hit ? { kind: 'event', id: hit.id } : null;
  }

  /**
   * The marker (an event or a cluster) nearest a point on screen, if its edge is within
   * `reach` CSS px of it: a finger is wider than a cursor, and a tap just beside a marker meant
   * the marker, not the country under it.
   */
  markerNear(x: number, y: number, reach: number): PickId | null {
    if (!this.visible) return null;
    let best: PickId | null = null;
    let nearest = Number.POSITIVE_INFINITY;
    for (const d of this.drawn.values()) {
      if (!d.visible) continue;
      const w = Cesium.SceneTransforms.worldToWindowCoordinates(this.scene, d.position, scratchWin);
      if (!w) continue;
      const gap = Math.hypot(w.x - x, w.y - y) - d.point.pixelSize / 2;
      if (gap <= reach && gap < nearest) {
        nearest = gap;
        best = d.point.id as PickId;
      }
    }
    return best;
  }

  /**
   * What events take on screen now: every visible marker (with a margin) and the title beside
   * it, where they are in this frame — a title travels with its marker, so the boxes are right
   * while the view moves too. Nothing placed after them may cover these.
   */
  obstacles(): Rect[] {
    const out: Rect[] = [];
    if (!this.visible) return out;
    for (const d of this.drawn.values()) {
      if (!d.visible) continue;
      const w = Cesium.SceneTransforms.worldToWindowCoordinates(this.scene, d.position, scratchWin);
      if (!w) continue;
      const size = d.point.pixelSize + 8;
      out.push({ x: w.x - size / 2, y: w.y - size / 2, width: size, height: size });
      if (d.title) out.push({ x: w.x + d.title.dx, y: w.y - 11, width: d.title.width, height: 22 });
    }
    return out;
  }
}
