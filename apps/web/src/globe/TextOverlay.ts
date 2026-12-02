/**
 * The text layer over the globe: one 2D canvas with exactly the screen's pixels, on which all
 * text on the globe is drawn with every frame — place names, event titles and cluster counts,
 * country names, frontline names and the marked place.
 *
 * Text used to be Cesium labels (all of it at first, then all but the place names): part of the
 * 3D picture, soft on any screen with one pixel per CSS pixel — a Windows monitor at 100 % —
 * and smeared whenever the globe's resolution went down. Here every string is a bitmap drawn
 * once for this screen (textSprites.ts) and copied onto whole pixels.
 *
 * The layers keep their own text and say where it goes (their `paint`); this class owns the
 * canvas: its size in device pixels, the bitmaps, and the fonts they are drawn with.
 */
import type * as Cesium from 'cesium';
import { TextSprites } from './textSprites';

export interface OverlayFrame {
  ctx: CanvasRenderingContext2D;
  sprites: TextSprites;
  /** The globe's frame, CSS px. */
  width: number;
  height: number;
  /** Device pixels per CSS pixel: for sizes (plates, dots, gaps)… */
  dpr: number;
  /** …and for positions, across and down: the canvas's real pixels over the frame's. */
  sx: number;
  sy: number;
}

export type OverlayPainter = (frame: OverlayFrame) => void;

/** Sharper than this is not visible, and a phone's canvas would get needlessly large. */
const MAX_DENSITY = 3;
/** A page zoomed far out: text is tiny anyway, and a canvas needs some pixels. */
const MIN_DENSITY = 0.5;

type DeviceEntry = ResizeObserverEntry & {
  devicePixelContentBoxSize?: ReadonlyArray<{ inlineSize: number; blockSize: number }>;
};

export class TextOverlay {
  readonly sprites: TextSprites;
  private readonly canvas: HTMLCanvasElement;
  /** Made here (no canvas was given): removed again with the layer. */
  private readonly ownCanvas: boolean;
  private readonly ctx: CanvasRenderingContext2D | null;
  private painters: OverlayPainter[] = [];
  /** The canvas's size in device pixels as the browser counts it (not every browser does). */
  private deviceBox: { width: number; height: number } | null = null;
  private observer: ResizeObserver | null = null;
  private readonly onFonts = () => {
    this.sprites.clear();
    this.onInvalidate?.();
    this.scene.requestRender();
  };
  /** Text widths changed (a font arrived, the screen's density changed): placements are stale. */
  onInvalidate: (() => void) | null = null;

  /**
   * `canvas`: where to draw — an element laid exactly over the globe's own canvas, under every
   * panel, that lets clicks and touches through (GlobeView renders it). Without one, the layer
   * makes its own beside the globe's canvas.
   */
  constructor(
    private readonly scene: Cesium.Scene,
    canvas?: HTMLCanvasElement,
  ) {
    this.ownCanvas = !canvas;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      Object.assign(canvas.style, {
        position: 'absolute',
        left: '0',
        top: '0',
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      });
      scene.canvas.parentElement?.appendChild(canvas);
    }
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = new TextSprites(this.density());
    // A canvas draws with a web font only once it has loaded: ask for both faces now, and
    // draw afresh whenever one arrives (names in other alphabets bring their own files).
    const fonts = document.fonts as FontFaceSet | undefined;
    if (fonts?.addEventListener) {
      fonts.addEventListener('loadingdone', this.onFonts);
      void Promise.all(
        ['400', 'italic 400'].map((face) => fonts.load(`${face} 12px "Inter Variable"`)),
      ).then(this.onFonts, () => undefined);
    }
    // At 125 % or 150 % scaling (or a zoomed page) the frame is not a whole number of CSS
    // pixels, and its size in device pixels cannot be worked out from them: a canvas one pixel
    // off is resampled as a whole, and every letter on it softens. The browser knows.
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver((entries) => {
        const box = (entries[entries.length - 1] as DeviceEntry | undefined)
          ?.devicePixelContentBoxSize?.[0];
        this.deviceBox = box ? { width: box.inlineSize, height: box.blockSize } : null;
        this.scene.requestRender();
      });
      try {
        this.observer.observe(canvas, { box: 'device-pixel-content-box' });
      } catch {
        // Not supported (Safari): sizes are rounded from CSS pixels, exact on its 2× screens.
        this.observer.observe(canvas);
      }
    }
  }

  destroy(): void {
    (document.fonts as FontFaceSet | undefined)?.removeEventListener?.('loadingdone', this.onFonts);
    this.observer?.disconnect();
    this.painters = [];
    this.ctx?.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.ownCanvas) this.canvas.remove();
  }

  /** Painters draw in the order they were added: the last one's text is on top. */
  add(painter: OverlayPainter): void {
    this.painters.push(painter);
  }

  private density(): number {
    return Math.min(MAX_DENSITY, Math.max(MIN_DENSITY, window.devicePixelRatio || 1));
  }

  /** With every frame of the globe: size the canvas to the screen and let every layer draw. */
  draw(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const width = this.scene.canvas.clientWidth;
    const height = this.scene.canvas.clientHeight;
    if (width <= 0 || height <= 0) return;
    const dpr = this.density();
    let pw = Math.max(1, Math.round(width * dpr));
    let ph = Math.max(1, Math.round(height * dpr));
    // The browser's count, unless it is of another size (it arrives after a resize) or density.
    const box = this.deviceBox;
    if (
      box &&
      Math.abs(box.width - width * dpr) < 1.5 &&
      Math.abs(box.height - height * dpr) < 1.5
    ) {
      pw = box.width;
      ph = box.height;
    }
    // Resizing empties a canvas (and is slow): only when the size changed.
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    if (this.sprites.setDensity(dpr)) this.onInvalidate?.();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pw, ph);
    const frame: OverlayFrame = {
      ctx,
      sprites: this.sprites,
      width,
      height,
      dpr,
      sx: pw / width,
      sy: ph / height,
    };
    for (const paint of this.painters) {
      ctx.globalAlpha = 1;
      paint(frame);
    }
    ctx.globalAlpha = 1;
  }
}
