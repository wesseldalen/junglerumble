import type { GameSimulation } from '../game/GameSimulation';
import { drawBackground } from './background';
import { PPM, dither, hash, makeCanvas, mix, rect, type Ctx, type View } from './gfx';
import { themeAt, THEMES } from './palette';
import { fx } from './particles';
import { drawCharacter, type Figure } from './sprites/characters';
import { drawEnemy } from './sprites/enemies';
import { drawHazard } from './sprites/hazards';
import { drawBridges, drawPlatform, drawProps, type PropState } from './sprites/platforms';

export interface FigureAt {
  fig: Figure;
  /** World position of the feet. */
  x: number;
  y: number;
}

export interface Frame {
  sim: GameSimulation;
  figures: FigureAt[];
  time: number;
  props: PropState;
  quality: 'high' | 'low';
}

const WATER_H = 64;
const waterCache = new Map<string, HTMLCanvasElement>();

/** Water body with a dithered fade into the deep, cached per palette and width. */
function waterBody(water: string, deep: string, w: number) {
  const key = `${water}${w}`;
  let img = waterCache.get(key);
  if (!img) {
    const [c, wctx] = makeCanvas(w, WATER_H);
    rect(wctx, 0, 0, w, WATER_H, water);
    wctx.fillStyle = deep;
    for (let y = 6; y < WATER_H; y++) {
      const t = Math.min(0.7, y / 60);
      for (let x = 0; x < w; x++) if (dither(x, y, t)) wctx.fillRect(x, y, 1, 1);
    }
    waterCache.set(key, (img = c));
  }
  return img;
}

function drawWater(ctx: Ctx, sim: GameSimulation, v: View, time: number) {
  const top = v.sy(sim.level.waterY);
  if (top >= v.h) return;
  const p = THEMES[themeAt(sim.level, v.wx(v.w >> 1)).cur];
  ctx.globalAlpha = 0.85;
  ctx.drawImage(waterBody(p.water, p.waterDeep, v.w), 0, Math.max(0, top));
  if (top + WATER_H < v.h) rect(ctx, 0, top + WATER_H, v.w, v.h - top - WATER_H, mix(p.water, p.waterDeep, 0.7));
  ctx.globalAlpha = 1;
  // Rolling wave crest and drifting glints
  const shift = Math.floor(time * 8);
  ctx.fillStyle = p.waterLight;
  for (let x = 0; x < v.w; x++) {
    const wx = x + v.px;
    const wave = ((wx + shift) >> 3) % 2 === 0 ? 0 : 1;
    ctx.fillRect(x, top - wave, 1, 1);
    if (hash(wx >> 2, Math.floor(time * 2) + (wx & 3)) < 0.03) ctx.fillRect(x, top + 3 + ((wx * 7) % 12), 2, 1);
  }
}

/** The Creeping Bramble: a wall of writhing thorn vines with glowing eyes, its edge at chase.x. */
function drawBramble(ctx: Ctx, sim: GameSimulation, v: View, time: number) {
  const c = sim.chase;
  if (!c.enabled) return;
  const edge = v.sx(c.x);
  if (edge < -30) return;
  const core = edge - 12;
  if (core > 0) rect(ctx, 0, 0, core, v.h, '#1a0a22');
  for (let y = 0; y < v.h; y += 4) {
    const wy = y + v.py;
    const reach = 4 + Math.round(6 + 5 * Math.sin(wy * 0.09 + time * 2.6) + 4 * hash(wy >> 2, 3));
    const col = (wy >> 2) % 3 === 0 ? '#3a1a4a' : (wy >> 2) % 3 === 1 ? '#2b1238' : '#4a1f52';
    rect(ctx, core, y, reach, 4, col);
    rect(ctx, core - 1, y, 2, 4, '#1a0a22');
    // Thorns
    if ((wy >> 2) % 2 === 0) rect(ctx, core + reach - 1, y - 1, 1, 2, '#e0c0f0');
    if (hash(wy >> 2, 9) < 0.4) rect(ctx, core + (reach >> 1), y + 3, 1, 2, '#c9a0d8');
  }
  // Eyes peering out of the dark
  for (let i = 0; i < 4; i++) {
    const ey = Math.round(v.h * (0.2 + i * 0.2) + Math.sin(time + i) * 3);
    const blink = Math.sin(time * 0.7 + i * 1.9) > 0.95;
    if (blink) continue;
    const ex = core - 10 - (i % 2) * 6;
    rect(ctx, ex, ey, 3, 2, '#ff2a4a');
    rect(ctx, ex + 6, ey, 3, 2, '#ff2a4a');
  }
}

export function renderFrame(ctx: Ctx, v: View, f: Frame) {
  const { sim, time } = f;
  drawBackground(ctx, sim.level, v, f.quality);
  drawBridges(ctx, sim.level, v);
  for (const p of sim.platforms) drawPlatform(ctx, p, v);
  drawProps(ctx, sim.level, v, time, f.props);
  for (const h of sim.hazards) {
    const sx = v.sx(h.x);
    if (sx < -80 || sx > v.w + 80) continue;
    drawHazard(ctx, h, v, time);
  }
  for (const e of sim.enemies) {
    const sx = v.sx(e.x);
    if (sx < -40 || sx > v.w + 40) continue;
    drawEnemy(ctx, e, sx, v.sy(e.y), time);
  }
  for (const fa of f.figures) drawCharacter(ctx, fa.fig, v.sx(fa.x), v.sy(fa.y));
  fx.draw(ctx, v);
  drawWater(ctx, sim, v, time);
  drawBramble(ctx, sim, v, time);
}

export { PPM };
