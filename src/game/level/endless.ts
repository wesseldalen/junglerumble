import { createRng, type Rng } from '../math';
import { LevelBuilder } from './LevelBuilder';
import type { EnemyDef, HazardDef, LevelDef, PlatformDef, SectionDef, SectionTheme } from './types';

/**
 * Endless level generator. The run is an unlimited band of thin floating platforms over the
 * water, generated just ahead of the player (see `band`): one route that wanders up and down,
 * laid out in cells. Cells hold slabs, logs, crumbling stones, gliding platforms, collapsing
 * bridges, seesaws, rope swings, mushroom bounces across wide water, and long platforms
 * carrying obstacles. Now and then the route forks (see `fork`): a mushroom in a gap bounces
 * you up to a high route of branches running above the low one. Difficulty ramps with
 * distance. Everything is seeded, so a seed always produces the same run.
 *
 * Jump budget (see PLAYER): ~3.2 m apex, ~5.5 m running jump, ~7.5 m sprint jump. Gaps stay
 * inside a plain running jump and each platform is at most 1.4 m higher than the last.
 */

export interface LevelChunk {
  platforms: PlatformDef[];
  enemies: EnemyDef[];
  hazards: HazardDef[];
  sections: SectionDef[];
}

/** Every ZONE_LENGTH metres a new biome begins (name, palette, weather; purely cosmetic). */
export const ZONE_LENGTH = 200;
export const ZONES: { name: string; theme: SectionTheme }[] = [
  { name: 'Green Hollow', theme: 'entrance' },
  { name: 'Mushroom Glade', theme: 'mushroom' },
  { name: 'Blossom Grove', theme: 'blossom' },
  { name: 'Old Ruins', theme: 'ruins' },
  { name: 'Amber Woods', theme: 'autumn' },
  { name: 'Murky Swamp', theme: 'swamp' },
  { name: 'Golden Savanna', theme: 'savanna' },
  { name: 'High Canopy', theme: 'canopy' },
  { name: 'Sunbaked Dunes', theme: 'desert' },
  { name: 'Crystal Hollow', theme: 'crystal' },
  { name: 'Deep Thicket', theme: 'deep' },
  { name: 'Frost Peaks', theme: 'frost' },
  { name: 'Ember Ridge', theme: 'volcano' },
  { name: 'Moonlit Jungle', theme: 'night' },
];

/** Index of the zone (not wrapped) that covers world position `x`. */
export function zoneIndexAt(x: number) {
  return Math.max(0, Math.floor(x / ZONE_LENGTH));
}

export function zoneAt(index: number) {
  return ZONES[index % ZONES.length];
}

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
/** No obstacles before here, so a run always starts with a short calm stretch. */
const SAFE_START = 40;
/** Distance over which difficulty ramps from 0 to 1. */
const RAMP = 650;

/** The high route of a fork runs this far above the low one (clear of jumps from below). */
export const FORK_RISE = 5.8;
/** Bounce of the mushroom that leads up to a high route. */
const FORK_BOUNCE = 24;

type CellKind = 'long' | 'log' | 'crumble' | 'glide' | 'bridge' | 'seesaw' | 'swing' | 'bounce' | 'slab';

export class EndlessGenerator {
  readonly level: LevelDef;
  /** Everything up to here has been generated. */
  generatedTo: number;
  private rng: Rng;
  private chunkIndex = 0;
  private zone = 0;
  /** Height of the last platform placed. */
  private top = BAND_BOTTOM;
  /** Whether the last cell was solid ground (gliding platforms, swings and bounces start from it). */
  private prevSolid = true;
  /** The last cell was a ride (gliding platform, swing, bounce, seesaw): the next one stays near its height. */
  private afterRide = false;
  /** The last cell was a bounce or swing, which fling you a long way. */
  private afterFling = false;
  /** Never two cells of crumbling stones in a row. */
  private afterCrumble = false;
  /** Right edge and height of the previous cell's platform (null when it doesn't end in a plain gap). */
  private prevRight: number | null = null;
  private prevTop = BAND_BOTTOM;
  /** Cells of the current fork still to come (the low route stays flat under the high one). */
  private forkLeft = 0;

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
    this.prevRight = 22;
    this.append(b.chunk());
  }

  /** Difficulty 0..1 by distance. */
  difficulty(x: number) {
    return Math.min(1, Math.max(0, (x - 40) / RAMP));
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
    b.setTheme(zoneAt(this.zone).theme);
    while (this.generatedTo < x) {
      // New zone? (name + palette change, purely cosmetic)
      const nextZoneStart = (this.zone + 1) * ZONE_LENGTH;
      if (this.generatedTo >= nextZoneStart) {
        this.zone++;
        const z = zoneAt(this.zone);
        b.section(z.name, z.theme, nextZoneStart, nextZoneStart + ZONE_LENGTH);
      }
      this.band(b, this.difficulty(this.generatedTo));
    }
    const c = b.chunk();
    this.append(c);
    return c;
  }

  /** Picks what the next cell holds. */
  private pickCell(d: number, room: number, inFork: boolean): CellKind {
    const r = this.rng;
    // After a bounce or swing you come in fast and far: land on something wide and solid.
    if (this.afterFling) return room > 1 && r.chance(0.5) ? 'long' : r.chance(0.3) ? 'log' : 'slab';
    const ride = this.prevSolid && !inFork && room > 1;
    const w: [CellKind, number][] = [
      ['long', room > 1 ? 0.34 : 0],
      ['log', 0.08],
      ['crumble', this.afterCrumble ? 0 : 0.1 + d * 0.06],
      ['glide', this.prevSolid && room > 1 ? 0.08 : 0],
      ['bridge', 0.07],
      ['seesaw', 0.06],
      ['swing', ride && d > 0.05 ? 0.05 + d * 0.05 : 0],
      ['bounce', ride && d > 0.05 ? 0.04 + d * 0.04 : 0],
      ['slab', 0.2],
    ];
    let k = r.next() * w.reduce((s, [, v]) => s + v, 0);
    for (const [kind, v] of w) {
      k -= v;
      if (k < 0) return kind;
    }
    return 'slab';
  }

  /**
   * A segment of the platform band, laid out in cells of CELL metres. The route wanders up and
   * down (each platform at most RISE higher or lower than the one before, within the band's
   * height range). Most cells also carry an obstacle, fish leap from the water in many gaps,
   * and now and then the route forks into a low and a high route.
   */
  private band(b: LevelBuilder, d: number) {
    const r = this.rng;
    const cells = 5 + Math.floor(r.next() * 4);
    // Cells carry their own edge gaps, so segments join seamlessly.
    const x0 = this.generatedTo;
    for (let i = 0; i < cells; i++) {
      const cs = x0 + i * CELL;
      let o1 = r.range(0.7, 1 + d * 0.8);
      let o2 = r.range(0.7, 1 + d * 0.8);
      // Start a fork here? Its entry is a mushroom in a widened gap before this cell.
      const forkStart =
        this.forkLeft === 0 && cs > 110 && this.prevSolid && this.prevRight !== null && !this.afterRide && r.chance(0.1 + d * 0.08);
      if (forkStart) this.forkLeft = 4 + Math.floor(r.next() * 2);
      const inFork = this.forkLeft > 0;
      const kind = forkStart ? 'slab' : this.pickCell(d, cells - i, inFork);
      // Wander up or down, staying inside the band (flat under a fork's high route).
      const reach = inFork || kind === 'glide' || kind === 'swing' ? 0 : this.afterRide ? 0.5 : RISE;
      const step = r.chance(0.25) ? 0 : r.range(-reach, reach);
      this.top = Math.round(Math.min(BAND_TOP, Math.max(BAND_BOTTOM, this.top + step)) * 4) / 4;
      const top = this.top;
      if (forkStart) o1 = Math.max(o1, this.prevRight! + 3.3 - cs);
      // Long platforms keep their full length: their obstacles need the room.
      if (kind === 'long') {
        o1 = Math.min(o1, 1);
        o2 = Math.min(o2, 1);
      }
      // Left and right edge of what this cell placed (for gap fish and decorations).
      const left = cs + o1;
      let right = cs + CELL - o2;
      let solid = true;
      let crumble = false;
      let ride = false;
      let plainGap = true;
      const calm = cs < SAFE_START;
      switch (kind) {
        case 'long': {
          // Two cells long (three, further in) carrying ground obstacles past the landing area.
          const span = d > 0.1 && i + 2 < cells && r.chance(0.45 + d * 0.3) ? 3 : 2;
          right = cs + span * CELL - o2;
          b.block(left, right, top, SLAB, 'island');
          if (!calm && !inFork && d > 0.2 && r.chance(0.15 + d * 0.15)) {
            // A barrel stack at the far end keeps rolling barrels back at you: jump each one.
            // They smash well short of the near end, so landing on the platform is safe.
            b.hazard({ type: 'barrels', x: right - 1.6, y: top, dir: -1, range: right - left - 7.1, variant: 'break', period: r.range(3.1, 3.7) - d * 0.5, phase: r.next() });
            if (r.chance(0.5 + d * 0.3)) this.overhead(b, d, left + 2.5, top);
          } else if (!calm) {
            let wait = this.groundObstacle(b, d, right, left + 7.5, top, inFork, false);
            // The second one sits clear of where a jump over the first lands, and stays put.
            if (span === 3) wait = this.groundObstacle(b, d, right, left + 17.5, top, inFork, true) || wait;
            // Nothing overhead where you have to stand and wait (crusher, roller).
            if (!inFork && !wait && r.chance(0.6 + d * 0.3)) this.overhead(b, d, left + 2.5, top);
          }
          i += span - 1;
          break;
        }
        case 'log':
        case 'slab':
          b.block(left, right, top, kind === 'log' ? LOG : SLAB, kind === 'log' ? 'log' : 'island');
          if (!calm && !inFork) this.decorate(b, d, left, right, top);
          break;
        case 'crumble': {
          // Two crumbling stones: keep moving.
          for (const [l, rr] of [[0.7, 3.1], [4.9, 7.3]]) {
            const p = b.block(cs + l, cs + rr, top, CRUMBLE, 'stone');
            p.behavior = { type: 'crumble', delay: 0.6 - d * 0.2, respawn: 4 };
          }
          right = cs + 7.3;
          // A bee above, for anyone who hops too high between them.
          if (!calm && !inFork && r.chance(0.3 + d * 0.3)) this.flyer(b, d, cs + 4, top);
          solid = false;
          crumble = true;
          break;
        }
        case 'glide':
          // A gliding platform carries you across the cell (boarded from the solid one before it).
          b.moving(cs + 0.5, cs + 3.5, top, 4, 0, r.range(3.6, 4.4) - d * 0.6, 'leaf', r.next());
          solid = false;
          ride = true;
          plainGap = false;
          break;
        case 'bridge':
          b.bridge(left, right, top, true);
          // Bridges collapse under you: only a bee overhead, never anything on the planks.
          if (!calm && !inFork && r.chance(0.45 + d * 0.3)) this.flyer(b, d, (left + right) / 2, top);
          solid = false;
          break;
        case 'seesaw':
          b.seesaw(left, right, top, 0.24);
          if (!calm && !inFork && r.chance(0.4 + d * 0.3)) this.overhead(b, d, (left + right) / 2, top);
          // Its far end dips under you: the next platform stays near this height.
          solid = false;
          ride = true;
          break;
        case 'swing': {
          // A rope swing over open water: catch it, ride it, let go at the far end.
          b.swing(cs + 4, top, 2.4, 5, 0.42 + d * 0.08, r.range(3.1, 3.6), r.next());
          right = cs + 4 + 1.2;
          solid = false;
          ride = true;
          plainGap = false;
          break;
        }
        case 'bounce': {
          // Open water with a mushroom in the middle: drop onto it and bounce across.
          const capTop = top - 0.8;
          b.mushroom(cs + 4, capTop, this.level.waterY, 21, 2.4);
          // A fish under it for anyone who misses the cap.
          if (!calm && r.chance(0.5)) this.fish(b, cs + 6.4, top);
          right = cs + 5.2;
          solid = false;
          ride = true;
          plainGap = false;
          break;
        }
      }
      // The gap before this cell: a fork's mushroom, or maybe a leaping fish.
      const gapL = this.prevRight;
      if (forkStart && gapL !== null) {
        this.fork(b, d, (gapL + left) / 2, top, cs + this.forkLeft * CELL);
      } else if (gapL !== null && plainGap && !calm && left - gapL > 1.8 && r.chance(0.55 + d * 0.4)) {
        this.fish(b, (gapL + left) / 2, Math.min(this.prevTop, top));
      }
      if (inFork) this.forkLeft = Math.max(0, this.forkLeft - (kind === 'long' ? (right - cs > 2 * CELL ? 3 : 2) : 1));
      this.prevRight = plainGap ? right : null;
      this.prevTop = top;
      this.prevSolid = solid;
      this.afterRide = ride;
      this.afterFling = kind === 'bounce' || kind === 'swing';
      this.afterCrumble = crumble;
    }
    this.generatedTo = x0 + cells * CELL;
  }

  /**
   * A fork: a springy mushroom sits low in the gap at `x`. Jump the gap as usual to stay on the
   * low route, or drop onto the mushroom to bounce up to a high route of branches that runs
   * FORK_RISE above it until `end`, then drops back down. The high route has no ground
   * obstacles, but longer gaps, crumbling stones and swooping birds.
   */
  private fork(b: LevelBuilder, d: number, x: number, top: number, end: number) {
    const r = this.rng;
    b.mushroom(x, top - 0.9, this.level.waterY, FORK_BOUNCE, 2);
    const hi = top + FORK_RISE;
    // Starts far enough ahead that the bounce rises clear of its edge.
    let at = x + 3.9;
    let first = true;
    while (at < end - 4) {
      const w = r.range(3.2, 5.5);
      const x1 = Math.min(at + w, end - 1);
      if (x1 - at < 2.2) break;
      if (!first && d > 0.15 && r.chance(0.3 + d * 0.15)) {
        const p = b.block(at, x1, hi, CRUMBLE, 'stone');
        p.behavior = { type: 'crumble', delay: 0.5, respawn: 4 };
      } else {
        b.block(at, x1, hi, LOG, 'branch');
        // Birds up here swoop from behind: keep moving.
        if (!first && d > 0.1 && r.chance(0.4 + d * 0.3)) b.enemy({ type: 'bird', x: (at + x1) / 2, y: hi + 6, ampX: 2 });
      }
      at = x1 + r.range(1.6, 2.4 + d * 0.9);
      first = false;
    }
  }

  /** Overhead obstacles for a plain single-cell platform (see `groundObstacle` for why not ground ones). */
  private decorate(b: LevelBuilder, d: number, left: number, right: number, top: number) {
    if (right - left < 4.5) return;
    const r = this.rng;
    if (r.chance(0.75 + d * 0.25)) this.overhead(b, d, (left + right) / 2, top);
  }

  /**
   * One ground obstacle at `at` on a long platform, past where a jump onto it lands. (Short
   * platforms never get one: a jump over a gap can land anywhere on them.) Returns whether it
   * is one you wait in front of (a crusher, a roller).
   */
  private groundObstacle(b: LevelBuilder, d: number, right: number, at: number, top: number, inFork: boolean, still: boolean): boolean {
    const r = this.rng;
    const pool: [string, number][] = [
      ['spikes', 0.22],
      ['thornbush', 0.1],
      ['enemy', still ? 0 : 0.25],
      ['ball', 0.12],
      ['crates', 0.08],
      ['crusher', !inFork && d > 0.15 ? 0.16 : 0],
      ['darts', d > 0.1 && !still ? 0.14 : 0],
      ['roller', d > 0.25 && !still ? 0.12 : 0],
      ['popspikes', d > 0.05 ? 0.14 + d * 0.06 : 0],
      ['tnt', d > 0.15 ? 0.08 : 0],
      ['snapjaw', !inFork && d > 0.2 && !still ? 0.09 : 0],
    ];
    let k = r.next() * pool.reduce((s, [, v]) => s + v, 0);
    let kind = 'spikes';
    for (const [name, v] of pool) {
      k -= v;
      if (k < 0) {
        kind = name;
        break;
      }
    }
    switch (kind) {
      case 'spikes':
        b.hazard({ type: 'spikes', x: at, y: top, w: r.chance(0.5) ? 1 : 1.4 + d * 0.4 });
        break;
      case 'thornbush':
        b.hazard({ type: 'thornbush', x: at, y: top });
        break;
      case 'enemy': {
        // Spore puffers and hopping frogs are ones you wait for (the cloud to clear, the frog to land).
        const type = this.groundEnemy(b, d, at - 1.5, Math.min(right - 3, at + 3), top, still);
        return type === 'sporecap' || type === 'frog';
      }
      case 'ball':
        if (inFork) b.hazard({ type: 'spikes', x: at, y: top, w: 1.2 });
        else this.swingBall(b, at, top);
        break;
      case 'crates':
        // A crate wall: hop over, or smash through by bumping it from below.
        b.crates(at, top, r.chance(0.5 + d * 0.3) ? 2 : 1);
        break;
      case 'crusher':
        // A stone block that slams down: wait for it to rise, then run under.
        b.hazard({ type: 'crusher', x: at, y: top + 4.2, groundY: top, w: 2.4, period: r.range(3.8, 4.6) - d * 0.6, phase: r.next() });
        return true;
      case 'popspikes':
        // Floor spikes that shoot up on a timer: jump them, or run across while they're down.
        b.hazard({ type: 'popspikes', x: at, y: top, w: d > 0.4 && r.chance(0.35) ? 2.2 : r.chance(0.5) ? 1.2 : 1.6, period: r.range(2.2, 3) - d * 0.4, phase: r.next() });
        break;
      case 'tnt':
        // TNT before a crate wall: jump it cleanly, or touch it and run for it.
        b.hazard({ type: 'tnt', x: at, y: top, variant: r.chance(0.5) ? 'crate' : 'barrel' });
        if (r.chance(0.5)) b.crates(at + 2.2, top, 1);
        break;
      case 'snapjaw':
        // A snapping plant in a stone pot: wait for it to sink, then hop over the pot.
        b.snapjaw(at, top);
        return true;
      case 'darts': {
        // A carved stone spitting darts back along the platform: jump them, then hop over the
        // stone itself.
        const x = at + 2.5;
        b.block(x - 0.75, x + 0.75, top + 1.4, 1.4, 'none', { type: 'static' }, { d: 1.6 });
        b.hazard({ type: 'darttrap', x, y: top + 0.45, range: 4.5, period: r.range(1.8, 2.6) - d * 0.55, phase: r.next() });
        break;
      }
      case 'roller':
        // A spiked ball rolling back and forth: it can't be stomped, jump it as it comes at you.
        b.enemy({ type: 'roller', x: at, y: top, minX: at - 1.5, maxX: Math.min(right - 2.5, at + 4.5), speed: 2 + d * 0.9 });
        // You hang back until it rolls towards you.
        return true;
    }
    return false;
  }

  /** Something above the route: falling rock/branch (keep moving) or a high flyer. */
  private overhead(b: LevelBuilder, d: number, x: number, top: number) {
    const r = this.rng;
    // Right after a bounce or swing you come in high: nothing up there.
    if (this.afterFling) return;
    const k = r.next();
    if (k < 0.3) b.hazard({ type: 'rock', x, y: top + 7, groundY: top, trigger: 4 + d * 1.5 });
    else if (k < 0.45) b.hazard({ type: 'branch', x, y: top + 7.5, groundY: top, trigger: 4 + d });
    else this.flyer(b, d, x, top);
  }

  /** A bee hovering high (only a full jump at the wrong moment reaches it) or a diving bird. */
  private flyer(b: LevelBuilder, d: number, x: number, top: number) {
    const r = this.rng;
    // Measured from the higher of this and the previous platform, whose jumps pass overhead.
    const base = Math.max(top, this.prevTop);
    if (d > 0.15 && r.chance(0.35)) b.enemy({ type: 'bird', x, y: base + 7, ampX: 2.5 });
    else b.enemy({ type: 'wasp', x, y: base + 5.5, ampX: r.range(1.2, 2.2), ampY: 0.25, period: r.range(3, 4.2), phase: r.next() * 6 });
  }

  /** A fish that leaps out of the water at `x`, its apex just above the platforms at `top` (only a low hop meets it). */
  private fish(b: LevelBuilder, x: number, top: number) {
    const r = this.rng;
    b.enemy({ type: 'fish', x, y: top + 0.55, period: r.range(2.4, 3.4), phase: r.next() });
  }

  /** Spiked ball swinging above the platform: walk under it, don't jump into it. */
  private swingBall(b: LevelBuilder, x: number, top: number) {
    const r = this.rng;
    const length = 3.2;
    b.hazard({ type: 'swinglog', x, y: top + 2.7 + length, length, amp: r.range(0.6, 0.85), period: r.range(2.6, 3.4), phase: r.next() });
  }

  /** A ground creature patrolling minX..maxX. */
  private groundEnemy(b: LevelBuilder, d: number, minX: number, maxX: number, top: number, still: boolean) {
    const r = this.rng;
    // Only creatures you can stomp (or bounce on): on thin platforms there is no room to dodge
    // something that can't be beaten.
    const pool: EnemyDef['type'][] = ['snail', 'caterpillar', 'beetle'];
    if (d > 0.2) pool.push('boar', 'boar');
    // Spore puffers: stomp them before they puff, never into the cloud.
    if (d > 0.15 && !still) pool.push('sporecap');
    // Frogs hop back and forth: stomp one as it lands, or slip past while it sits.
    if (d > 0.2 && !still) pool.push('frog');
    const type = pool[Math.floor(r.next() * pool.length)];
    const x = (minX + maxX) / 2;
    if (type === 'frog') {
      b.enemy({ type, x: x - 1.4, y: top, x2: x + 1.4, y2: top, period: r.range(1.8, 2.4) - d * 0.3 });
      return type;
    }
    const speed = (type === 'beetle' ? 2 : type === 'snail' ? 0.8 : 1.2) * (1 + d * 0.6);
    b.enemy({ type, x, y: top, minX, maxX, speed });
    return type;
  }
}
