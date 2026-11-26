import type { LevelDef, SectionTheme } from '../game/level/types';
import { createRng } from '../game/math';
import { disc, dither, ellipse, makeCanvas, px, rect, type Ctx, type View } from './gfx';
import { THEMES, themeAt, type ThemePalette } from './palette';

const TILE = 512;

interface Layer {
  img: HTMLCanvasElement;
  /** Horizontal / vertical parallax factor (0 = fixed to screen, 1 = moves with the world). */
  f: number;
  /** Pixel offset of the tile's bottom below the horizon line. */
  drop: number;
  /** Colour used to fill below the tile. */
  fill: string | null;
}

/** Wrap-safe x for seamless tiles: draws at x and x ± TILE. */
function wrap(c: Ctx, x: number, draw: (x: number) => void) {
  draw(x);
  if (x < 40) draw(x + TILE);
  if (x > TILE - 40) draw(x - TILE);
}

function clouds(p: ThemePalette, seed: number) {
  const [img, c] = makeCanvas(TILE, 90);
  const rng = createRng(seed);
  for (let i = 0; i < 7; i++) {
    const x = rng.range(0, TILE);
    const y = rng.range(14, 70);
    const w = rng.range(18, 40);
    wrap(c, x, (xx) => {
      ellipse(c, xx, y + 3, w, 6, p.cloudShade);
      for (let k = 0; k < 4; k++) disc(c, xx - w * 0.6 + k * w * 0.4, y - (k % 2 ? 4 : 1), w * 0.32, p.cloud);
      rect(c, xx - w, y + 3, w * 2, 4, p.cloudShade);
    });
  }
  return img;
}

function far(theme: SectionTheme, p: ThemePalette, seed: number) {
  const H = 120;
  const [img, c] = makeCanvas(TILE, H);
  const rng = createRng(seed);
  if (theme === 'ruins') {
    // Stepped temples on the horizon
    for (let i = 0; i < 4; i++) {
      const x = rng.range(0, TILE);
      const steps = rng.int(4, 6);
      wrap(c, x, (xx) => {
        for (let s = 0; s < steps; s++) rect(c, xx - (steps - s) * 9, H - (s + 1) * 12, (steps - s) * 18, 12, s % 2 ? p.far : p.farShade);
        rect(c, xx - 6, H - steps * 12 - 10, 12, 10, p.farShade);
        rect(c, xx - 2, H - steps * 12 - 6, 4, 6, p.far);
      });
    }
  } else {
    // Rolling hills built from a summed sine skyline (periodic over the tile).
    const k1 = rng.int(2, 3);
    const k2 = rng.int(5, 7);
    const ph = rng.range(0, 6);
    for (let x = 0; x < TILE; x++) {
      const a = (x / TILE) * Math.PI * 2;
      const h = 50 + Math.sin(a * k1 + ph) * 22 + Math.sin(a * k2) * 10;
      const top = Math.round(H - h);
      rect(c, x, top, 1, H - top, p.far);
      for (let y = top; y < H; y++) if (dither(x, y, ((y - top) / 60) * 0.6)) px(c, x, y, p.farShade);
    }
  }
  return img;
}

function mid(theme: SectionTheme, p: ThemePalette, seed: number) {
  const H = 150;
  const [img, c] = makeCanvas(TILE, H);
  const rng = createRng(seed);
  rect(c, 0, H - 30, TILE, 30, p.mid);
  const n = theme === 'deep' ? 14 : 10;
  for (let i = 0; i < n; i++) {
    const x = rng.range(0, TILE);
    const tall = rng.range(50, 120);
    wrap(c, x, (xx) => {
      if (theme === 'mushroom') {
        const cw = rng.range(14, 26);
        rect(c, xx - 3, H - tall, 6, tall, p.midShade);
        ellipse(c, xx, H - tall, cw, cw * 0.45, p.mid);
        rect(c, xx - cw, H - tall, cw * 2 + 1, 3, p.midShade);
        for (let d = 0; d < 3; d++) px(c, xx - cw / 2 + d * cw / 2, H - tall - 3, p.far);
      } else if (theme === 'canopy') {
        rect(c, xx - 4, H - tall, 8, tall, p.midShade);
        for (let k = 0; k < 4; k++) disc(c, xx + rng.range(-16, 16), H - tall + rng.range(-8, 6), rng.range(10, 16), k % 2 ? p.mid : p.midShade);
      } else if (theme === 'ruins') {
        // Broken columns between palms
        if (i % 2) {
          rect(c, xx - 5, H - tall * 0.6, 10, tall, p.midShade);
          rect(c, xx - 7, H - tall * 0.6, 14, 4, p.mid);
        } else {
          rect(c, xx - 1, H - tall, 3, tall, p.midShade);
          for (let k = -2; k <= 2; k++) ellipse(c, xx + k * 6, H - tall + Math.abs(k) * 3, 7, 2, p.mid);
        }
      } else {
        rect(c, xx - 3, H - tall, 6, tall, p.midShade);
        const r = rng.range(14, 22);
        disc(c, xx, H - tall, r, p.mid);
        disc(c, xx - r * 0.7, H - tall + r * 0.4, r * 0.7, p.mid);
        disc(c, xx + r * 0.7, H - tall + r * 0.4, r * 0.7, p.midShade);
        disc(c, xx - r * 0.3, H - tall - r * 0.3, r * 0.4, p.far);
      }
    });
  }
  return img;
}

function near(p: ThemePalette, seed: number) {
  const H = 70;
  const [img, c] = makeCanvas(TILE, H);
  const rng = createRng(seed);
  rect(c, 0, H - 16, TILE, 16, p.near);
  for (let i = 0; i < 26; i++) {
    const x = rng.range(0, TILE);
    const r = rng.range(8, 18);
    const leafy = rng.chance(0.4);
    wrap(c, x, (xx) => {
      if (leafy) {
        // Fern fronds
        for (let k = -3; k <= 3; k++) {
          for (let s = 0; s < r; s++) px(c, xx + k * s * 0.35, H - 14 - s + Math.abs(k) * s * 0.12, k % 2 ? p.nearShade : p.near);
        }
      } else {
        disc(c, xx, H - 14, r, p.near);
        disc(c, xx + r * 0.4, H - 12, r * 0.6, p.nearShade);
      }
    });
  }
  return img;
}

const layerCache = new Map<SectionTheme, Layer[]>();

function layersFor(theme: SectionTheme, quality: 'high' | 'low'): Layer[] {
  let layers = layerCache.get(theme);
  if (!layers) {
    const p = THEMES[theme];
    const seed = theme.length * 101 + theme.charCodeAt(0);
    layers = [
      { img: clouds(p, seed), f: 0.06, drop: 0, fill: null },
      { img: far(theme, p, seed + 1), f: 0.15, drop: 30, fill: p.farShade },
      { img: mid(theme, p, seed + 2), f: 0.32, drop: 70, fill: p.mid },
      { img: near(p, seed + 3), f: 0.55, drop: 110, fill: p.near },
    ];
    layerCache.set(theme, layers);
  }
  return quality === 'low' ? layers.filter((_, i) => i !== 2) : layers;
}

/** Sky gradient in hard bands with dithered seams. */
function drawSky(ctx: Ctx, p: ThemePalette, v: View) {
  const bands = p.sky;
  const bandH = Math.ceil(v.h / bands.length);
  for (let i = 0; i < bands.length; i++) {
    rect(ctx, 0, i * bandH, v.w, bandH + 1, bands[i]);
    if (i > 0) {
      const y0 = i * bandH;
      ctx.fillStyle = bands[i - 1];
      for (let y = 0; y < 4; y++) for (let x = 0; x < v.w; x++) if (dither(x, y, 0.75 - y * 0.2)) ctx.fillRect(x, y0 + y, 1, 1);
    }
  }
}

const skyCache = new Map<string, HTMLCanvasElement>();

function drawTheme(ctx: Ctx, theme: SectionTheme, v: View, horizon: number, quality: 'high' | 'low') {
  const p = THEMES[theme];
  const key = `${theme}${v.w}x${v.h}`;
  let sky = skyCache.get(key);
  if (!sky) {
    if (skyCache.size > 12) skyCache.clear();
    const [img, c] = makeCanvas(v.w, v.h);
    drawSky(c, p, v);
    skyCache.set(key, (sky = img));
  }
  ctx.drawImage(sky, 0, 0);
  // Sun
  disc(ctx, v.w - 46, 28, 11, '#fff4c0');
  disc(ctx, v.w - 46, 28, 8, '#ffffff');
  for (const l of layersFor(theme, quality)) {
    const ox = -(((Math.round(v.px * l.f) % TILE) + TILE) % TILE);
    const bottom = Math.round(horizon + l.drop);
    const y = bottom - l.img.height;
    for (let x = ox; x < v.w; x += TILE) ctx.drawImage(l.img, x, y);
    if (l.fill && bottom < v.h) rect(ctx, 0, bottom, v.w, v.h - bottom, l.fill);
  }
}

/**
 * Parallax backdrop for the section around the camera. Layers drift slower than the world
 * horizontally and track the camera vertically at a fraction of its movement.
 */
export function drawBackground(ctx: Ctx, level: LevelDef, v: View, quality: 'high' | 'low') {
  const camX = v.wx(v.w >> 1);
  const camY = v.wy(v.h >> 1);
  // Horizon sits a bit below centre and sinks slowly as the camera climbs.
  const horizon = Math.round(v.h * 0.42 + camY * 16 * 0.12);
  const { cur, next, t } = themeAt(level, camX);
  drawTheme(ctx, cur, v, horizon, quality);
  if (t > 0.02 && next !== cur) {
    ctx.globalAlpha = Math.round(t * 8) / 8;
    drawTheme(ctx, next, v, horizon, quality);
    ctx.globalAlpha = 1;
  }
}
