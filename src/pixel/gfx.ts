/**
 * Low-level pixel-art drawing helpers. Everything is drawn with integer-aligned `fillRect`s on
 * canvases with smoothing disabled, so every shape stays crisp at any upscale.
 */

export type Ctx = CanvasRenderingContext2D;

/** World units → pixels. One metre is 16 pixels in the low-resolution frame. */
export const PPM = 16;

export const OUTLINE = '#1a1226';

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

export function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  const w0 = Math.round(x + w) - x0;
  const h0 = Math.round(y + h) - y0;
  if (w0 <= 0 || h0 <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(x0, y0, w0, h0);
}

export function px(ctx: Ctx, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

/** Filled pixel ellipse built from horizontal spans. */
export function ellipse(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string) {
  ctx.fillStyle = color;
  const ryi = Math.max(0, Math.round(ry));
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);
  for (let dy = -ryi; dy <= ryi; dy++) {
    const t = ryi === 0 ? 0 : dy / (ry + 0.5);
    const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
    ctx.fillRect(x0 - hw, y0 + dy, hw * 2 + 1, 1);
  }
}

export const disc = (ctx: Ctx, cx: number, cy: number, r: number, color: string) => ellipse(ctx, cx, cy, r, r, color);

/** 1px Bresenham line. */
export function line(ctx: Ctx, xa: number, ya: number, xb: number, yb: number, color: string, thick = 1) {
  ctx.fillStyle = color;
  let x0 = Math.round(xa);
  let y0 = Math.round(ya);
  const x1 = Math.round(xb);
  const y1 = Math.round(yb);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  const o = Math.floor(thick / 2);
  for (let guard = 0; guard < 4000; guard++) {
    ctx.fillRect(x0 - o, y0 - o, thick, thick);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

/** Pixel triangle pointing up, base centred on (cx, baseY). */
export function spike(ctx: Ctx, cx: number, baseY: number, halfW: number, h: number, color: string) {
  ctx.fillStyle = color;
  for (let i = 0; i < h; i++) {
    const hw = Math.round((halfW * (h - i)) / h);
    ctx.fillRect(Math.round(cx) - hw, Math.round(baseY) - i - 1, hw * 2 + 1, 1);
  }
}

/** Deterministic 2D hash in [0, 1). */
export function hash(x: number, y: number, seed = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 4×4 Bayer matrix for ordered dithering. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const dither = (x: number, y: number, t: number) => t * 16 > BAYER[(y & 3) * 4 + (x & 3)] + 0.5;

// ───────────────────────── colour ─────────────────────────

function parse(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number) {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

const mixCache = new Map<string, string>();
/** Linear mix of two hex colours, cached (renderers call this every frame). */
export function mix(a: string, b: string, t: number) {
  const q = Math.round(t * 32) / 32;
  const key = `${a}${b}${q}`;
  let v = mixCache.get(key);
  if (!v) {
    const [r1, g1, b1] = parse(a);
    const [r2, g2, b2] = parse(b);
    v = toHex(r1 + (r2 - r1) * q, g1 + (g2 - g1) * q, b1 + (b2 - b1) * q);
    mixCache.set(key, v);
  }
  return v;
}

export const darken = (c: string, t: number) => mix(c, '#000000', t);
export const lighten = (c: string, t: number) => mix(c, '#ffffff', t);

// ───────────────────────── sprites ─────────────────────────

/** Adds a 1px outline around every opaque pixel of a canvas (in place). */
export function outline(canvas: HTMLCanvasElement, color = OUTLINE) {
  const ctx = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const [r, g, b] = parse(color);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 128;
  const marks: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (solid(x, y)) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) marks.push(y * w + x);
    }
  for (const i of marks) {
    d[i * 4] = r;
    d[i * 4 + 1] = g;
    d[i * 4 + 2] = b;
    d[i * 4 + 3] = 255;
  }
  // Snap half-transparent pixels to fully opaque or clear.
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 128 ? 255 : 0;
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export interface Sprite {
  img: HTMLCanvasElement;
  /** Anchor in sprite pixels (drawn at the target point). */
  ax: number;
  ay: number;
}

const spriteCache = new Map<string, Sprite>();

/**
 * Builds (once) and caches a sprite. `draw` paints into a canvas of w×h with a 1px margin for
 * the outline; the anchor is given relative to the painted area.
 */
export function cached(key: string, w: number, h: number, ax: number, ay: number, draw: (ctx: Ctx) => void, doOutline = true): Sprite {
  let s = spriteCache.get(key);
  if (!s) {
    const [c, ctx] = makeCanvas(w + 2, h + 2);
    ctx.translate(1, 1);
    draw(ctx);
    if (doOutline) outline(c);
    s = { img: c, ax: ax + 1, ay: ay + 1 };
    spriteCache.set(key, s);
  }
  return s;
}

/** Sprite from a text pixel map. `.` and space are transparent. */
export function fromMap(key: string, rows: string[], pal: Record<string, string>, ax: number, ay: number, doOutline = false): Sprite {
  const w = Math.max(...rows.map((r) => r.length));
  return cached(
    key,
    w,
    rows.length,
    ax,
    ay,
    (ctx) => {
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          const col = pal[row[x]];
          if (col) px(ctx, x, y, col);
        }
      });
    },
    doOutline,
  );
}

/** Draws a sprite at integer screen coordinates, optionally mirrored / rotated / squashed. */
export function blit(
  ctx: Ctx,
  s: Sprite,
  x: number,
  y: number,
  opts: { flipX?: boolean; flipY?: boolean; rot?: number; sx?: number; sy?: number; alpha?: number } = {},
) {
  const { flipX = false, flipY = false, rot = 0, sx = 1, sy = 1, alpha = 1 } = opts;
  if (alpha <= 0) return;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const plain = !flipX && !flipY && rot === 0 && sx === 1 && sy === 1;
  if (alpha < 1) ctx.globalAlpha = alpha;
  if (plain) {
    ctx.drawImage(s.img, rx - s.ax, ry - s.ay);
  } else {
    ctx.save();
    ctx.translate(rx, ry);
    // World rotations are counter-clockwise with y up; the screen's y points down.
    if (rot) ctx.rotate(-rot);
    ctx.scale((flipX ? -1 : 1) * sx, (flipY ? -1 : 1) * sy);
    ctx.drawImage(s.img, -s.ax, -s.ay);
    ctx.restore();
  }
  if (alpha < 1) ctx.globalAlpha = 1;
}

/** World → screen mapping for one frame (camera snapped to whole pixels). */
export class View {
  /** Camera centre in pixels (world metres × PPM, rounded). */
  px = 0;
  py = 0;
  w = 320;
  h = 200;

  set(cx: number, cy: number, w: number, h: number) {
    this.px = Math.round(cx * PPM);
    this.py = Math.round(cy * PPM);
    this.w = w;
    this.h = h;
  }
  sx(wx: number) {
    return Math.round(wx * PPM) - this.px + (this.w >> 1);
  }
  sy(wy: number) {
    return this.py - Math.round(wy * PPM) + (this.h >> 1);
  }
  /** World x at screen pixel x. */
  wx(sx: number) {
    return (sx - (this.w >> 1) + this.px) / PPM;
  }
  wy(sy: number) {
    return (this.py - sy + (this.h >> 1)) / PPM;
  }
  get left() {
    return this.wx(0);
  }
  get right() {
    return this.wx(this.w);
  }
  get top() {
    return this.wy(0);
  }
  get bottom() {
    return this.wy(this.h);
  }
}
