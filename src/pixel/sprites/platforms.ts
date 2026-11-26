import type { LevelDef, PlatformDef } from '../../game/level/types';
import type { PlatformRuntime } from '../../game/types';
import { PPM, OUTLINE, blit, cached, darken, disc, dither, ellipse, hash, lighten, line, px, rect, type Ctx, type Sprite, type View } from '../gfx';
import { THEMES } from '../palette';

/** Room above/below a platform's box for grass tufts and hanging roots. */
const TOP = 6;
const BOTTOM = 14;

const WOOD = ['#c47c3c', '#a8642e', '#7a4420', '#e09a56'];

function grassTop(c: Ctx, w: number, def: PlatformDef, seed: number) {
  const [hi, mid, lo] = THEMES[def.theme].grass;
  rect(c, 0, TOP, w, 5, mid);
  rect(c, 0, TOP, w, 1, hi);
  for (let x = 0; x < w; x++) {
    const r = hash(x, 0, seed);
    // Tufts above the surface
    if (r < 0.35) rect(c, x, TOP - 1 - Math.floor(r * 6), 1, 1 + Math.floor(r * 6), r < 0.12 ? hi : mid);
    // Ragged drips into the soil
    const drip = 5 + Math.floor(hash(x >> 1, 1, seed) * 4);
    rect(c, x, TOP + 5, 1, drip - 4, lo);
    if (hash(x, 2, seed) < 0.3) px(c, x, TOP + 1 + Math.floor(hash(x, 3, seed) * 3), hi);
  }
  // A few flowers
  for (let x = 6; x < w - 6; x += 9) {
    const r = hash(x, 5, seed);
    if (r < 0.28) {
      const col = r < 0.1 ? '#ff6a8a' : r < 0.2 ? '#ffe24a' : '#ffffff';
      rect(c, x, TOP - 3, 1, 3, lo);
      px(c, x - 1, TOP - 4, col);
      px(c, x + 1, TOP - 4, col);
      px(c, x, TOP - 5, col);
      px(c, x, TOP - 3, col);
      px(c, x, TOP - 4, '#ffb02a');
    }
  }
}

function soil(c: Ctx, w: number, h: number, def: PlatformDef, seed: number) {
  const [mid, dark, pebble] = THEMES[def.theme].soil;
  rect(c, 0, TOP, w, h, mid);
  for (let y = 0; y < h; y++) {
    const t = Math.min(1, y / 90);
    for (let x = 0; x < w; x++) if (dither(x, y, t * 0.8)) px(c, x, TOP + y, dark);
  }
  for (let i = 0; i < (w * h) / 60; i++) {
    const x = Math.floor(hash(i, 7, seed) * w);
    const y = 10 + Math.floor(hash(i, 8, seed) * (h - 10));
    rect(c, x, TOP + y, 2, 1, pebble);
    px(c, x, TOP + y + 1, dark);
  }
  rect(c, 0, TOP, 1, h, darken(dark, 0.3));
  rect(c, w - 1, TOP, 1, h, darken(dark, 0.3));
}

function stoneBlocks(c: Ctx, w: number, h: number, base: string, seed: number, glyphs: boolean) {
  const hi = lighten(base, 0.2);
  const lo = darken(base, 0.28);
  rect(c, 0, TOP, w, h, base);
  const bh = 10;
  for (let row = 0; row * bh < h; row++) {
    const y = TOP + row * bh;
    rect(c, 0, y, w, 1, hi);
    rect(c, 0, y + bh - 1, w, 1, lo);
    const off = row % 2 ? 8 : 0;
    for (let x = off; x < w; x += 16) {
      rect(c, x, y, 1, bh, lo);
      if (glyphs && hash(x, row, seed) < 0.25 && row * bh + bh < h) {
        // Carved spiral glyph
        const gx = x + 4;
        const gy = y + 2;
        rect(c, gx, gy, 6, 1, lo);
        rect(c, gx, gy, 1, 6, lo);
        rect(c, gx, gy + 5, 6, 1, lo);
        rect(c, gx + 5, gy + 2, 1, 4, lo);
        rect(c, gx + 2, gy + 2, 3, 1, lo);
      }
      if (hash(x, row + 50, seed) < 0.3) px(c, x + 3, y + 4, lo);
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (dither(x, y, Math.min(0.6, y / 160))) px(c, x, TOP + y, lo);
  rect(c, 0, TOP, 1, h, darken(lo, 0.3));
  rect(c, w - 1, TOP, 1, h, darken(lo, 0.3));
}

function moss(c: Ctx, w: number, def: PlatformDef, seed: number) {
  const [hi, mid, lo] = THEMES[def.theme].grass;
  for (let x = 0; x < w; x++) {
    const d = 2 + Math.floor(hash(x >> 1, 9, seed) * 3);
    rect(c, x, TOP, 1, d, mid);
    if (hash(x, 10, seed) < 0.3) rect(c, x, TOP + d, 1, 2, lo);
    if (hash(x, 11, seed) < 0.25) px(c, x, TOP - 1, mid);
  }
  rect(c, 0, TOP, w, 1, hi);
}

function woodPlank(c: Ctx, x: number, y: number, w: number, h: number) {
  rect(c, x, y, w, h, WOOD[0]);
  rect(c, x, y, w, 1, WOOD[3]);
  rect(c, x, y + h - 1, w, 1, WOOD[2]);
  for (let i = 3; i < w - 2; i += 7) rect(c, x + i, y + 2, 3, 1, WOOD[1]);
}

function bark(c: Ctx, w: number, h: number, seed: number, leaves: boolean, def: PlatformDef) {
  rect(c, 0, TOP, w, h, '#8a5430');
  rect(c, 0, TOP, w, 2, '#a86a3e');
  rect(c, 0, TOP + h - 2, w, 2, '#5a341c');
  for (let i = 0; i < w / 5; i++) {
    const x = Math.floor(hash(i, 12, seed) * w);
    const y = 3 + Math.floor(hash(i, 13, seed) * Math.max(1, h - 6));
    rect(c, x, TOP + y, 4, 1, '#6a3e22');
  }
  if (leaves) {
    const [hi, mid, lo] = THEMES[def.theme].grass;
    for (let x = 4; x < w - 2; x += 10) {
      const r = hash(x, 14, seed);
      if (r < 0.6) {
        ellipse(c, x, TOP + 1, 4, 2, mid);
        px(c, x - 1, TOP, hi);
      }
      if (r > 0.5) ellipse(c, x + 3, TOP + h + 1, 3, 2, lo);
    }
  }
}

/** Static look of a platform, cached per platform. Anchor is the centre of its box. */
export function platformSprite(def: PlatformDef): Sprite {
  const w = Math.round(def.w * PPM);
  const h = Math.round(def.h * PPM);
  const seed = Math.floor(def.x * 13 + def.y * 7);
  return cached(`plat-${def.id}`, w, h + TOP + BOTTOM, w / 2, TOP + h / 2, (c) => {
    switch (def.look) {
      case 'grass':
        soil(c, w, h, def, seed);
        grassTop(c, w, def, seed);
        break;
      case 'island': {
        const [mid, dark] = THEMES[def.theme].soil;
        // Tapered underside with hanging roots
        for (let y = 0; y < h + 8; y++) {
          const inset = y < h ? Math.floor((y * y) / (h * 2.2)) : Math.floor(w / 2 - 6 + (y - h));
          if (inset * 2 >= w) break;
          rect(c, inset, TOP + y, w - inset * 2, 1, y > h * 0.6 ? dark : mid);
        }
        for (let x = 4; x < w - 4; x += 5) {
          if (hash(x, 15, seed) < 0.5) rect(c, x, TOP + h - 3, 1, 4 + Math.floor(hash(x, 16, seed) * 8), '#5a8a2c');
        }
        grassTop(c, w, def, seed);
        break;
      }
      case 'stone':
        stoneBlocks(c, w, h, '#9a968a', seed, false);
        moss(c, w, def, seed);
        break;
      case 'ruin':
        stoneBlocks(c, w, h, '#c4aa7a', seed, true);
        moss(c, w, def, seed);
        break;
      case 'wood':
        woodPlank(c, 0, TOP, w, h);
        rect(c, 0, TOP + 5, w, 1, WOOD[1]);
        for (const x of [2, w - 4]) {
          rect(c, x, TOP + 2, 2, 2, '#5a5a6a');
          rect(c, x, TOP + h - 4, 2, 2, '#5a5a6a');
        }
        break;
      case 'plank':
        for (let x = 0; x < w; x += 6) woodPlank(c, x, TOP, Math.min(5, w - x), h);
        break;
      case 'swing':
        woodPlank(c, 0, TOP, w, h);
        rect(c, 2, TOP + 1, 2, 2, '#d8c08a');
        rect(c, w - 4, TOP + 1, 2, 2, '#d8c08a');
        break;
      case 'seesaw':
        woodPlank(c, 0, TOP, w, h);
        moss(c, w, def, seed);
        break;
      case 'mushroom': {
        const cap = def.theme === 'canopy' ? '#ff8a3a' : def.theme === 'mushroom' ? '#4a8ae8' : '#e8402e';
        ellipse(c, w / 2, TOP + h, w / 2, h + 2, cap);
        rect(c, 0, TOP + h - 2, w, 3, darken(cap, 0.25));
        ellipse(c, w / 2 - 6, TOP + 1, w / 5, 2, lighten(cap, 0.3));
        for (const [dx, dy, r] of [[-0.3, 3, 2], [0.05, 1, 2], [0.32, 4, 1], [-0.1, 6, 1]]) disc(c, w / 2 + dx * w, TOP + dy, r, '#fff8e8');
        break;
      }
      case 'log':
        bark(c, w, h, seed, false, def);
        ellipse(c, 2, TOP + h / 2, 3, h / 2 - 1, '#e0b07a');
        disc(c, 2, TOP + h / 2, 2, '#c08a5a');
        break;
      case 'branch':
        bark(c, w, h, seed, true, def);
        break;
      case 'leaf': {
        const [hi, mid, lo] = THEMES[def.theme].grass;
        ellipse(c, w / 2, TOP + h / 2, w / 2, h / 2 + 2, mid);
        rect(c, 2, TOP + h / 2, w - 4, 1, lo);
        for (let x = 6; x < w - 6; x += 6) line(c, x, TOP + h / 2, x + 3, TOP, lo);
        rect(c, w / 4, TOP - 1, w / 2, 1, hi);
        break;
      }
      case 'pot':
        rect(c, 2, TOP, w - 4, h, '#8a8478');
        rect(c, 0, TOP, w, 4, '#aaa496');
        rect(c, 0, TOP + 3, w, 1, '#6e6a60');
        rect(c, 4, TOP + 8, w - 8, 2, '#6e6a60');
        rect(c, 3, TOP + 1, w - 6, 2, '#3a2a1e');
        break;
      case 'crate':
        rect(c, 0, TOP, w, h, WOOD[0]);
        rect(c, 0, TOP, w, 2, WOOD[2]);
        rect(c, 0, TOP + h - 2, w, 2, WOOD[2]);
        rect(c, 0, TOP, 2, h, WOOD[2]);
        rect(c, w - 2, TOP, 2, h, WOOD[2]);
        line(c, 2, TOP + 2, w - 3, TOP + h - 3, WOOD[1], 2);
        line(c, w - 3, TOP + 2, 2, TOP + h - 3, WOOD[1], 2);
        px(c, 3, TOP + 3, WOOD[3]);
        break;
    }
  }, def.look !== 'grass' && def.look !== 'stone' && def.look !== 'ruin' && def.look !== 'island');
}

const ropeColor = '#d8b878';
const ropeDark = '#9a7a48';

function sagRope(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, sag: number) {
  const n = Math.max(2, Math.abs(x1 - x0));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t + sag * 4 * t * (1 - t);
    px(ctx, x, y, ropeColor);
    px(ctx, x, y + 1, ropeDark);
  }
}

const post = cached('post', 3, 18, 1, 18, (c) => {
  rect(c, 0, 0, 3, 18, WOOD[1]);
  rect(c, 0, 0, 3, 1, WOOD[3]);
});

/** Ropes and posts for each bridge group (drawn behind the planks). */
export function drawBridges(ctx: Ctx, level: LevelDef, v: View) {
  const groups = new Map<string, PlatformDef[]>();
  for (const p of level.platforms) if (p.group) groups.set(p.group, [...(groups.get(p.group) ?? []), p]);
  for (const planks of groups.values()) {
    const x0 = Math.min(...planks.map((p) => p.x - p.w / 2));
    const x1 = Math.max(...planks.map((p) => p.x + p.w / 2));
    if (v.sx(x1) < -20 || v.sx(x0) > v.w + 20) continue;
    const top = planks[0].y + planks[0].h / 2;
    const a = v.sx(x0);
    const b = v.sx(x1);
    const y = v.sy(top);
    blit(ctx, post, a, y + 2);
    blit(ctx, post, b, y + 2);
    const sag = Math.min(10, (b - a) / 20);
    sagRope(ctx, a, y - 15, b, y - 15, sag);
    sagRope(ctx, a, y + 1, b, y + 1, sag * 0.4);
    for (let x = a + 8; x < b - 4; x += 8) {
      const t = (x - a) / (b - a);
      const ry = y - 15 + sag * 4 * t * (1 - t);
      line(ctx, x, ry + 1, x, y - 1, ropeDark);
    }
  }
}

/** Mushroom stems, swing ropes and the seesaw post: drawn behind the platform itself. */
function drawSupports(ctx: Ctx, p: PlatformRuntime, v: View) {
  const def = p.def;
  const b = def.behavior;
  const cx = v.sx(p.x);
  if (def.look === 'mushroom' && def.stem) {
    const capBottom = v.sy(p.y - def.h / 2);
    const len = Math.round(def.stem * PPM);
    const sw = Math.max(6, Math.round(def.w * PPM * 0.22));
    rect(ctx, cx - (sw >> 1) - 1, capBottom, sw + 2, len, OUTLINE);
    rect(ctx, cx - (sw >> 1), capBottom, sw, len, '#f4ead4');
    rect(ctx, cx - (sw >> 1), capBottom, 2, len, '#fffaf0');
    rect(ctx, cx + (sw >> 1) - 2, capBottom, 2, len, '#d8c8a8');
    // Gills under the cap
    rect(ctx, cx - (sw >> 1) - 3, capBottom, sw + 6, 2, '#d8c8a8');
  } else if (b.type === 'swing') {
    const pivotX = v.sx(def.x);
    const pivotY = v.sy(def.y + b.length);
    const halfW = Math.round((def.w * PPM) / 2) - 3;
    const top = v.sy(p.y + def.h / 2);
    line(ctx, pivotX - 2, pivotY, cx - halfW, top, ropeDark);
    line(ctx, pivotX + 2, pivotY, cx + halfW, top, ropeDark);
    rect(ctx, pivotX - 6, pivotY - 3, 13, 4, '#7a4a26');
  } else if (b.type === 'seesaw') {
    const y = v.sy(p.y - def.h / 2);
    for (let i = 0; i < 7; i++) rect(ctx, cx - i, y + i, i * 2 + 1, 1, i === 0 ? '#aaa496' : '#8a8478');
    rect(ctx, cx - 2, y + 7, 5, v.h - y, '#6a4428');
    rect(ctx, cx - 2, y + 7, 1, v.h - y, '#8a5a34');
  }
}

export function drawPlatform(ctx: Ctx, p: PlatformRuntime, v: View) {
  const def = p.def;
  if (p.phase === 'gone') return;
  const halfW = (def.w * PPM) / 2;
  const cx = v.sx(p.x);
  if (cx + halfW < -40 || cx - halfW > v.w + 40) return;
  drawSupports(ctx, p, v);
  const shake = p.shake > 0 ? Math.round(Math.sin(performance.now() * 0.08) * (1 + p.shake)) : 0;
  const squash = Math.round(p.squash * 3);
  const s = platformSprite(def);
  blit(ctx, s, cx + shake, v.sy(p.y) + squash, { rot: p.rot, alpha: p.opacity < 1 ? Math.round(p.opacity * 4) / 4 : 1 });
}

// ───────────────────────── Props ─────────────────────────

/** Top of the solid ground at x, so props can stand on it. */
export function topAt(level: LevelDef, x: number) {
  let best = -Infinity;
  for (const p of level.platforms) {
    if (p.behavior.type !== 'static' || p.h < 1 || Math.abs(x - p.x) > p.w / 2) continue;
    best = Math.max(best, p.y + p.h / 2);
  }
  return Number.isFinite(best) ? best : null;
}

const paw = (c: Ctx, x: number, y: number, col: string) => {
  ellipse(c, x, y + 2, 3, 2, col);
  for (const [dx, dy] of [[-3, -2], [-1, -3], [1, -3], [3, -2]]) px(c, x + dx, y + dy, col);
};

const signpost = cached('signpost', 26, 28, 13, 28, (c) => {
  rect(c, 11, 8, 4, 20, WOOD[1]);
  rect(c, 0, 2, 26, 13, WOOD[0]);
  rect(c, 0, 2, 26, 1, WOOD[3]);
  rect(c, 0, 14, 26, 1, WOOD[2]);
  paw(c, 13, 7, '#5a3416');
});

const fencePost = cached('fencepost', 3, 16, 1, 16, (c) => {
  rect(c, 0, 0, 3, 16, WOOD[1]);
  rect(c, 0, 0, 3, 1, WOOD[3]);
});

const flagPole = cached('flagpole', 3, 46, 1, 46, (c) => {
  rect(c, 0, 0, 3, 46, WOOD[1]);
  rect(c, 0, 0, 3, 2, '#ffd23a');
});

const flagCloth = (frame: number) =>
  cached(`flag${frame}`, 14, 14, 0, 0, (c) => {
    for (let x = 0; x < 13; x++) {
      const wave = Math.round(Math.sin(x * 0.7 + frame * 1.6) * (x / 12) * 1.5);
      const h = x > 9 ? 12 - (x - 9) * 2 : 13;
      rect(c, x, wave, 1, Math.max(6, h), x < 2 ? '#a82820' : '#d9362e');
    }
    paw(c, 6, 5, '#ffb6a0');
  });

const chest = (open: boolean) =>
  cached(`chest${open ? 1 : 0}`, 26, 26, 13, 26, (c) => {
    rect(c, 1, 12, 24, 14, WOOD[0]);
    for (const x of [1, 12, 22]) rect(c, x, 12, 3, 14, '#d9a640');
    if (open) {
      rect(c, 2, 8, 22, 4, '#ffd23a');
      for (let x = 3; x < 23; x += 3) px(c, x, 7, '#fff4a0');
      rect(c, 1, 0, 24, 6, WOOD[1]);
      rect(c, 1, 0, 24, 1, WOOD[3]);
    } else {
      rect(c, 1, 5, 24, 8, WOOD[1]);
      rect(c, 1, 5, 24, 1, WOOD[3]);
      for (const x of [1, 12, 22]) rect(c, x, 5, 3, 8, '#d9a640');
    }
    rect(c, 11, 13, 4, 5, '#e8c050');
    px(c, 12, 15, '#3a2a10');
  });

export interface PropState {
  /** Furthest x the local runner has reached (raises section flags). */
  maxX: number | null;
  won: boolean;
}

export function drawProps(ctx: Ctx, level: LevelDef, v: View, time: number, st: PropState) {
  const startY = topAt(level, 3) ?? 0;
  blit(ctx, signpost, v.sx(3), v.sy(startY) + 1);
  const fy = v.sy(startY) + 1;
  for (let i = 0; i <= 4; i++) blit(ctx, fencePost, v.sx(-9 + i * 1.5), fy);
  for (const dy of [-12, -6]) sagRope(ctx, v.sx(-9), fy + dy, v.sx(-3), fy + dy, 1);

  level.sections.forEach((s, i) => {
    const x = s.startX + (i === 0 ? 5 : 1.2);
    const y = topAt(level, x) ?? topAt(level, x + 2) ?? 0;
    const sx = v.sx(x);
    if (sx < -30 || sx > v.w + 30) return;
    const raised = st.maxX === null ? i === 0 : st.maxX > x;
    const sy = v.sy(y) + 1;
    blit(ctx, flagPole, sx, sy);
    blit(ctx, flagCloth(Math.floor(time * 6 + i) % 4), sx + 2, sy - (raised ? 44 : 24));
  });

  const gx = v.sx(level.goal.x + 1.2);
  const gy = v.sy(level.goal.y) + 1;
  // Golden glow pillar marking the shrine
  for (let i = 0; i < 6; i++) {
    rect(ctx, gx - 14 + ((i * 7) % 28), gy - 30 - ((time * 20 + i * 11) % 30), 1, 2, i % 2 ? '#fff4a0' : '#ffd23a');
  }
  blit(ctx, chest(st.won), gx, gy);
}
