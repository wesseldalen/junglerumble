import { createRng, type Rng } from '../math';
import { LevelBuilder } from './LevelBuilder';
import type { EnemyDef, HazardDef, LevelDef, PlatformDef, SectionDef, SectionTheme } from './types';

/**
 * Endless level generator. The run is an unlimited band of thin floating platforms over the
 * water, generated just ahead of the player (see `band`): one route that wanders up and down,
 * with grass slabs, logs, crumbling stones, gliding platforms, collapsing plank bridges and
 * longer platforms carrying a creature or spikes. Difficulty (gaps, crumbling stones, enemy
 * types) ramps with distance. Everything is seeded, so a seed always produces the same run.
 *
 * Jump budget (see PLAYER): ~3.2 m apex, ~5.5 m running jump, ~7.5 m sprint jump. Gaps stay
 * well inside a plain running jump and each platform is at most 1.4 m higher than the last.
 */

export interface LevelChunk {
  platforms: PlatformDef[];
  enemies: EnemyDef[];
  hazards: HazardDef[];
  sections: SectionDef[];
}

export const ZONE_LENGTH = 250;
const ZONES: { name: string; theme: SectionTheme }[] = [
  { name: 'Green Hollow', theme: 'entrance' },
  { name: 'Mushroom Glade', theme: 'mushroom' },
  { name: 'Old Ruins', theme: 'ruins' },
  { name: 'Deep Thicket', theme: 'deep' },
  { name: 'High Canopy', theme: 'canopy' },
];

/** Thickness of the thin floating platforms, logs and crumbling stones. */
const SLAB = 0.45;
const LOG = 0.6;
const CRUMBLE = 0.6;
const START_X = 0;

/** The platform band: heights it wanders within, the most it moves per platform, cell width. */
const BAND_BOTTOM = 0.5;
const BAND_TOP = 5;
const RISE = 1.4;
const CELL = 8;

export class EndlessGenerator {
  readonly level: LevelDef;
  /** Everything up to here has been generated. */
  generatedTo: number;
  private rng: Rng;
  private chunkIndex = 0;
  private zone = 0;
  /** Height of the last platform placed. */
  private top = BAND_BOTTOM;
  /** Whether the last cell was solid ground (gliding platforms need a stable place to wait). */
  private prevSolid = true;
  private afterGlide = false;
  /** Never two cells of crumbling stones in a row. */
  private afterCrumble = false;

  constructor(seed = 1) {
    this.rng = createRng(seed);
    this.level = {
      name: 'Endless Jungle',
      start: { x: START_X, y: 1.2 },
      goal: { x: Infinity, y: 0 },
      killY: -3.4,
      waterY: -3.6,
      length: Infinity,
      sections: [],
      platforms: [],
      enemies: [],
      hazards: [],
    };
    // A safe, flat start (also the menu backdrop).
    const b = this.builder();
    b.section(ZONES[0].name, ZONES[0].theme, -40, ZONE_LENGTH);
    b.ground(-40, 22, 0);
    this.generatedTo = 22;
    this.append(b.chunk());
  }

  /** Difficulty 0..1 by distance. */
  difficulty(x: number) {
    return Math.min(1, Math.max(0, (x - 40) / 1400));
  }

  private builder() {
    return new LevelBuilder(`c${this.chunkIndex++}_`);
  }

  private append(c: LevelChunk) {
    this.level.platforms.push(...c.platforms);
    this.level.enemies.push(...c.enemies);
    this.level.hazards.push(...c.hazards);
    this.level.sections.push(...c.sections);
  }

  /** Generates pieces until `x` is covered and returns the new chunk. */
  extendTo(x: number): LevelChunk {
    const b = this.builder();
    b.setTheme(ZONES[this.zone % ZONES.length].theme);
    while (this.generatedTo < x) {
      // New zone? (name + palette change, purely cosmetic)
      const nextZoneStart = (this.zone + 1) * ZONE_LENGTH;
      if (this.generatedTo >= nextZoneStart) {
        this.zone++;
        const z = ZONES[this.zone % ZONES.length];
        b.section(z.name, z.theme, nextZoneStart, nextZoneStart + ZONE_LENGTH);
      }
      this.piece(b);
    }
    const c = b.chunk();
    this.append(c);
    return c;
  }

  /** Adds one segment of the platform band starting at `generatedTo`. */
  private piece(b: LevelBuilder) {
    this.band(b, this.difficulty(this.generatedTo));
  }

  /**
   * A segment of the platform band: one route of thin floating platforms laid out in cells of
   * CELL metres, wandering up and down (each platform at most RISE higher or lower than the one
   * before, within the band's height range). Each cell holds a grass slab, a log, a pair of
   * crumbling stones, a gliding platform or a collapsing plank bridge, and double-length
   * platforms carry a creature or spikes.
   */
  private band(b: LevelBuilder, d: number) {
    const r = this.rng;
    const cells = 5 + Math.floor(r.next() * 4);
    // Cells carry their own edge gaps, so segments join seamlessly.
    const x0 = this.generatedTo;
    for (let i = 0; i < cells; i++) {
      const cs = x0 + i * CELL;
      const o1 = r.range(0.7, 1 + d * 0.5);
      const o2 = r.range(0.7, 1 + d * 0.5);
      const t = r.next();
      // Gliding platforms are boarded from solid ground at the same height, and left with a small step.
      const glide = t >= 0.48 + d * 0.06 && t < 0.57 && this.prevSolid && i + 1 < cells;
      // Wander up or down, staying inside the band.
      const reach = glide ? 0 : this.afterGlide ? 0.5 : RISE;
      const step = r.chance(0.25) ? 0 : r.range(-reach, reach);
      this.top = Math.round(Math.min(BAND_TOP, Math.max(BAND_BOTTOM, this.top + step)) * 4) / 4;
      const top = this.top;
      this.afterGlide = glide;
      let prevSolid = false;
      let crumble = false;
      if (t < 0.22 && i + 1 < cells) {
        // Double-length platform carrying one obstacle, past the middle (room to land first).
        const p = b.block(cs + o1, cs + 2 * CELL - o2, top, SLAB, 'island');
        const left = p.x - p.w / 2;
        const at = left + p.w * 0.62;
        if (r.chance(0.4)) b.hazard({ type: 'spikes', x: at, y: top, w: 1.4 });
        else if (r.chance(0.2)) b.hazard({ type: 'thornbush', x: at, y: top });
        else this.groundEnemy(b, d, left + 7.5, left + p.w - 4, top);
        i++;
        prevSolid = true;
      } else if (t < 0.38) {
        b.block(cs + o1, cs + CELL - o2, top, LOG, 'log');
        prevSolid = true;
      } else if (t < 0.48 + d * 0.06 && !this.afterCrumble) {
        // Two crumbling stones: keep moving.
        for (const [l, rr] of [[0.7, 3.1], [4.9, 7.3]]) {
          const p = b.block(cs + l, cs + rr, top, CRUMBLE, 'stone');
          p.behavior = { type: 'crumble', delay: 0.6, respawn: 4 };
        }
        crumble = true;
      } else if (glide) {
        // A gliding platform carries you across the cell (boarded from the solid one before it).
        b.moving(cs + 0.5, cs + 3.5, top, 4, 0, r.range(3.6, 4.4), 'leaf', r.next());
        prevSolid = false;
      } else if (t < 0.64) {
        b.bridge(cs + o1, cs + CELL - o2, top, true);
        prevSolid = false;
      } else {
        b.block(cs + o1, cs + CELL - o2, top, SLAB, 'island');
        prevSolid = true;
      }
      this.prevSolid = prevSolid;
      this.afterCrumble = crumble;
    }
    this.generatedTo = x0 + cells * CELL;
  }

  /** A ground creature patrolling minX..maxX. */
  private groundEnemy(b: LevelBuilder, d: number, minX: number, maxX: number, top: number) {
    const r = this.rng;
    // Only creatures you can stomp (or bounce on): on thin platforms there is no room to dodge
    // something that can't be beaten.
    const pool: EnemyDef['type'][] = ['snail', 'caterpillar', 'beetle'];
    if (d > 0.4) pool.push('boar');
    const type = pool[Math.floor(r.next() * pool.length)];
    const x = (minX + maxX) / 2;
    const speed = type === 'beetle' ? 2 : type === 'snail' ? 0.8 : 1.2;
    b.enemy({ type, x, y: top, minX, maxX, speed });
  }
}
