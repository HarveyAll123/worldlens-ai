/**
 * Sharp text for the globe: each string is drawn once, in the screen's own pixels, into a small
 * bitmap that the text layer over the globe (TextOverlay) then copies onto whole pixels every
 * frame.
 *
 * Why not Cesium labels: they are part of the 3D picture. That picture is rendered below the
 * screen's resolution whenever frames get slow (perf/PerformanceManager) and stretched back, and
 * its letters come from one distance-field texture scaled to every size — small text smears
 * first. A 2D canvas above the globe keeps the screen's full resolution whatever the globe does.
 *
 * What a screen with few pixels needs (a Windows monitor at 100 % has one pixel per CSS pixel, a
 * Mac two): the same letters looked crisp on the Mac and blurred there.
 *  - Strokes that fill pixels. A regular letter's stroke is about 1.2 px wide at 12 px: on one
 *    pixel per CSS pixel no pixel is fully white, and the dark edge round it wins. Letters are
 *    drawn heavier the fewer pixels there are (`grade`), from the same font.
 *  - Letter tops on a pixel edge. The browser does not hint this font, so a 12 px name's
 *    lowercase letters end 6.55 px above the baseline — a grey row. Below two pixels per CSS
 *    pixel the size is nudged until that height is a whole number of pixels (`fit`).
 *  - No soft shadow: under coarse letters it reads as blur. The firm dark edge stays.
 *  - Everything on whole pixels: text is laid out in device pixels, so no baseline falls
 *    between two rows at 125 % or 150 % scaling.
 */

export interface TextStyle {
  /** CSS font shorthand at the nominal size and weight (what a 2× screen draws). */
  font: string;
  /** Font size, CSS px. */
  size: number;
  weight: number;
  italic: boolean;
  fill: string;
  /** The dark edge round the letters; null for text on a plate or a marker. */
  halo: string | null;
  /** Its width, CSS px (half of it lies outside the letters). */
  haloWidth: number;
  /** Extra space between letters, CSS px. */
  tracking: number;
  /** Whose height is fitted to whole pixels: the lowercase letters' or the capitals'. */
  fit: 'x' | 'cap';
  /** Weight added on a 1× screen, fading to none at 2×. */
  grade: number;
}

export const TEXT_FAMILY = '"Inter Variable", "Inter", system-ui, sans-serif';

/** A style with the usual defaults (regular, upright, no edge, lowercase fitted). */
export function textStyle(
  o: Pick<TextStyle, 'size' | 'fill'> & Partial<Omit<TextStyle, 'font'>>,
): TextStyle {
  const weight = o.weight ?? 400;
  const italic = o.italic ?? false;
  return {
    font: `${italic ? 'italic ' : ''}${weight} ${o.size}px ${TEXT_FAMILY}`,
    size: o.size,
    weight,
    italic,
    fill: o.fill,
    halo: o.halo ?? null,
    haloWidth: o.haloWidth ?? 0,
    tracking: o.tracking ?? 0,
    fit: o.fit ?? 'x',
    grade: o.grade ?? 100,
  };
}

/** Inter: the height of lowercase letters and of capitals, in em. */
export const FONT_HEIGHTS = { x: 1118 / 2048, cap: 1490 / 2048 } as const;

/** A soft shadow under the edge (2× screens and up): keeps a name apart from busy imagery. */
const GLOW_PX = 2.5;
const GLOW_ALPHA = 0.6;

/** How a style is drawn on a screen with `dpr` device pixels per CSS pixel. */
export interface ScreenText {
  /** CSS font shorthand, sized in device pixels. */
  font: string;
  /** Font size, device px. */
  px: number;
  weight: number;
  /** The dark edge's width, device px (0: none). */
  halo: number;
  /** The soft shadow's blur (device px) and strength (0: none). */
  glow: number;
  glowAlpha: number;
  /** Space between letters, device px. */
  tracking: number;
}

export function screenText(style: TextStyle, dpr: number): ScreenText {
  // 1 on a screen with one pixel per CSS pixel (or fewer), 0 from two up.
  const coarse = Math.min(1, Math.max(0, 2 - dpr));
  const weight = Math.round(style.weight + style.grade * coarse);
  // From two pixels per CSS pixel the nominal size stays: half a pixel there is not seen.
  const ratio = FONT_HEIGHTS[style.fit];
  const px = dpr < 2 ? Math.max(1, Math.round(style.size * dpr * ratio)) / ratio : style.size * dpr;
  const edge = style.halo !== null && style.haloWidth > 0;
  return {
    font: `${style.italic ? 'italic ' : ''}${weight} ${px.toFixed(3)}px ${TEXT_FAMILY}`,
    px,
    weight,
    halo: edge ? style.haloWidth * dpr : 0,
    glow: edge ? GLOW_PX * dpr * (1 - coarse) : 0,
    glowAlpha: edge ? GLOW_ALPHA * (1 - coarse) : 0,
    tracking: style.tracking * (px / style.size),
  };
}

export interface Sprite {
  image: HTMLCanvasElement;
  /** Inside the image, device px: the text's left edge… */
  ox: number;
  /** …the middle of its capital letters… */
  oy: number;
  /** …and its baseline. */
  base: number;
  /** The text's width in device px (whole) and in CSS px. */
  w: number;
  width: number;
}

const MAX_SPRITES = 900;

type Ctx = CanvasRenderingContext2D & { letterSpacing?: string };

function setFont(ctx: Ctx, s: ScreenText): void {
  ctx.font = s.font;
  // Not in every browser yet; where it is missing, names are simply unspaced (and measured so).
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${s.tracking}px`;
}

export class TextSprites {
  private sprites = new Map<TextStyle, Map<string, Sprite>>();
  private widths = new Map<TextStyle, Map<string, number>>();
  private screens = new Map<TextStyle, ScreenText>();
  private count = 0;
  private measureCtx: Ctx | null | undefined;

  constructor(private dpr: number) {}

  get density(): number {
    return this.dpr;
  }

  /** The screen's pixel density changed (another display, browser zoom): draw afresh. */
  setDensity(dpr: number): boolean {
    if (dpr === this.dpr) return false;
    this.dpr = dpr;
    // Weights and sizes follow the density, so widths change with it.
    this.clear();
    return true;
  }

  /** Fonts arrived or changed: widths and bitmaps made with the fallback font are stale. */
  clear(): void {
    this.sprites.clear();
    this.widths.clear();
    this.screens.clear();
    this.count = 0;
  }

  private screen(style: TextStyle): ScreenText {
    let s = this.screens.get(style);
    if (!s) this.screens.set(style, (s = screenText(style, this.dpr)));
    return s;
  }

  /** The width of a text in a style on this screen, device px. */
  private deviceWidth(text: string, style: TextStyle): number {
    let byText = this.widths.get(style);
    if (!byText) this.widths.set(style, (byText = new Map()));
    const cached = byText.get(text);
    if (cached !== undefined) return cached;
    const s = this.screen(style);
    if (this.measureCtx === undefined)
      this.measureCtx = document.createElement('canvas').getContext('2d') as Ctx | null;
    let width = text.length * (s.px * 0.56 + s.tracking);
    if (this.measureCtx) {
      setFont(this.measureCtx, s);
      width = this.measureCtx.measureText(text).width;
    }
    byText.set(text, width);
    return width;
  }

  /** The width of a text in a style, CSS px. */
  measure(text: string, style: TextStyle): number {
    return this.deviceWidth(text, style) / this.dpr;
  }

  /** The bitmap of a text in a style (drawn on first use), or null where canvases are missing. */
  get(text: string, style: TextStyle): Sprite | null {
    let byText = this.sprites.get(style);
    if (!byText) this.sprites.set(style, (byText = new Map()));
    const cached = byText.get(text);
    if (cached) return cached;
    if (this.count >= MAX_SPRITES) {
      // A long session names thousands of places; start over rather than keep them all.
      this.sprites.clear();
      this.count = 0;
      this.sprites.set(style, (byText = new Map()));
    }
    const sprite = this.draw(text, style);
    if (sprite) {
      byText.set(text, sprite);
      this.count++;
    }
    return sprite;
  }

  private draw(text: string, style: TextStyle): Sprite | null {
    const image = document.createElement('canvas');
    const ctx = image.getContext('2d') as Ctx | null;
    if (!ctx) return null;
    const s = this.screen(style);
    const width = this.deviceWidth(text, style);
    // Everything below is in device pixels, on whole ones: the baseline is a pixel row.
    const pad = Math.ceil(s.halo / 2 + s.glow) + 2;
    // Room for the tallest letters and accents above the baseline and the longest tails below.
    const above = Math.ceil(s.px * 1.08);
    const below = Math.ceil(s.px * 0.32);
    image.width = Math.ceil(width) + pad * 2;
    image.height = above + below + pad * 2;
    setFont(ctx, s);
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    const x = pad;
    const baseline = pad + above;
    if (s.halo > 0 && style.halo) {
      // 1. the soft shadow with the edge (fine screens only), 2. the edge, firm.
      ctx.strokeStyle = style.halo;
      ctx.lineWidth = s.halo;
      if (s.glow > 0) {
        ctx.shadowColor = `rgba(0, 0, 0, ${s.glowAlpha})`;
        ctx.shadowBlur = s.glow;
        ctx.strokeText(text, x, baseline);
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
      }
      ctx.strokeText(text, x, baseline);
    }
    // 3. the letters on top.
    ctx.fillStyle = style.fill;
    ctx.fillText(text, x, baseline);
    return {
      image,
      ox: x,
      oy: baseline - Math.round((s.px * FONT_HEIGHTS.cap) / 2),
      base: baseline,
      w: Math.round(width),
      width: width / this.dpr,
    };
  }
}

/**
 * Copies a text's bitmap onto a canvas (device px): its left edge, centre or right edge at `x`,
 * and the middle of its capitals — or its baseline — on the pixel row `y`.
 */
export function paintSprite(
  ctx: CanvasRenderingContext2D,
  sprite: Sprite,
  x: number,
  y: number,
  align: 'left' | 'center' | 'right' = 'left',
  anchor: 'middle' | 'baseline' = 'middle',
): void {
  const left =
    align === 'left' ? x : align === 'right' ? x - sprite.w : x - Math.round(sprite.w / 2);
  ctx.drawImage(
    sprite.image,
    left - sprite.ox,
    y - (anchor === 'middle' ? sprite.oy : sprite.base),
  );
}
