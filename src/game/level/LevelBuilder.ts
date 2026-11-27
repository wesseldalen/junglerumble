import type {
  EnemyDef,
  HazardDef,
  LevelDef,
  PlatformBehavior,
  PlatformDef,
  PlatformLook,
  SectionDef,
  SectionTheme,
} from './types';

const COLUMN_BOTTOM = -9;

/**
 * Small authoring DSL. Platforms are described by left/right edges and their top surface,
 * which is how level designers think about jumps.
 */
export class LevelBuilder {
  private platforms: PlatformDef[] = [];
  private enemies: EnemyDef[] = [];
  private hazards: HazardDef[] = [];
  private sections: SectionDef[] = [];
  private theme: SectionTheme = 'entrance';
  private counter = 0;

  private readonly idPrefix: string;

  /** `idPrefix` keeps ids unique when several builders feed one level (endless chunks). */
  constructor(idPrefix = '') {
    this.idPrefix = idPrefix;
  }

  private nextId(prefix: string) {
    this.counter += 1;
    return `${this.idPrefix}${prefix}${this.counter}`;
  }

  /** Current section theme for new blocks. */
  setTheme(theme: SectionTheme) {
    this.theme = theme;
    return this;
  }

  /** Everything built so far, as a chunk to append to a running level. */
  chunk() {
    return { platforms: this.platforms, enemies: this.enemies, hazards: this.hazards, sections: this.sections };
  }

  section(name: string, theme: SectionTheme, startX: number, endX: number) {
    this.theme = theme;
    this.sections.push({ index: this.sections.length, name, theme, startX, endX });
    return this;
  }

  /** Generic box platform. */
  block(
    x0: number,
    x1: number,
    top: number,
    h: number,
    look: PlatformLook,
    behavior: PlatformBehavior = { type: 'static' },
    extra: Partial<PlatformDef> = {},
  ) {
    const def: PlatformDef = {
      id: this.nextId('p'),
      x: (x0 + x1) / 2,
      y: top - h / 2,
      w: x1 - x0,
      h,
      d: extra.d ?? (look === 'branch' || look === 'log' ? 1.6 : 3.2),
      look,
      behavior,
      theme: this.theme,
      ...extra,
    };
    this.platforms.push(def);
    return def;
  }

  /** Solid column of terrain reaching down into the swamp. */
  ground(x0: number, x1: number, top: number, look: PlatformLook = 'grass') {
    return this.block(x0, x1, top, top - COLUMN_BOTTOM, look, { type: 'static' }, { d: 4.2 });
  }

  island(x0: number, x1: number, top: number, look: PlatformLook = 'island') {
    return this.block(x0, x1, top, 1.3, look);
  }

  moving(x0: number, x1: number, top: number, dx: number, dy: number, period: number, look: PlatformLook = 'leaf', phase = 0) {
    return this.block(x0, x1, top, look === 'leaf' ? 0.45 : 0.9, look, { type: 'moving', dx, dy, period, phase });
  }

  crumble(x0: number, x1: number, top: number, look: PlatformLook = 'ruin', delay = 0.55) {
    return this.block(x0, x1, top, 1.0, look, { type: 'crumble', delay, respawn: 4 });
  }

  /** Mushroom cap with a bouncy top. `groundTop` is where the stem stands. */
  mushroom(x: number, capTop: number, groundTop: number, power = 21, width = 2.8, heldBoost = 1.18) {
    const capH = 0.55;
    return this.block(x - width / 2, x + width / 2, capTop, capH, 'mushroom', { type: 'bounce', power, heldPower: power * heldBoost }, {
      stem: Math.max(0.4, capTop - capH - groundTop),
      d: 2.8,
    });
  }

  /** A stack of `count` breakable 1×1 crates standing on `top`. */
  crates(x: number, top: number, count = 1) {
    for (let i = 0; i < count; i++) this.block(x - 0.5, x + 0.5, top + 1 + i, 1, 'crate', { type: 'breakable', respawn: 8 }, { d: 1 });
    return this;
  }

  /** Rope swing: a plank hanging `length` below its pivot; `x`/`top` describe the bottom of the arc. */
  swing(x: number, top: number, w: number, length: number, amp: number, period: number, phase = 0) {
    return this.block(x - w / 2, x + w / 2, top, 0.4, 'swing', { type: 'swing', length, amp, period, phase }, { d: 1.6 });
  }

  /** Mossy seesaw tilting around its centre. */
  seesaw(x0: number, x1: number, top: number, maxAngle = 0.32) {
    return this.block(x0, x1, top, 0.45, 'seesaw', { type: 'seesaw', maxAngle }, { d: 1.8 });
  }

  /** A rope bridge. Collapsing bridges are built from individual falling planks. */
  bridge(x0: number, x1: number, top: number, collapsing = false) {
    const group = this.nextId('g');
    if (!collapsing) {
      return [this.block(x0, x1, top, 0.3, 'plank', { type: 'static' }, { group, d: 2.2 })];
    }
    const count = Math.max(2, Math.round((x1 - x0) / 1.4));
    const w = (x1 - x0) / count;
    const planks: PlatformDef[] = [];
    for (let i = 0; i < count; i++) {
      planks.push(
        this.block(x0 + i * w + 0.04, x0 + (i + 1) * w - 0.04, top, 0.3, 'plank', { type: 'falling', delay: 0.32, respawn: 5 }, { group, d: 2.2 }),
      );
    }
    return planks;
  }

  enemy(def: Omit<EnemyDef, 'id'>) {
    this.enemies.push({ id: this.nextId('e'), ...def });
    return this;
  }

  hazard(def: Omit<HazardDef, 'id'>) {
    this.hazards.push({ id: this.nextId('h'), ...def });
    return this;
  }

  /** Snapjaw plant living in a stone pot that is also a solid platform. */
  snapjaw(x: number, groundTop: number) {
    this.block(x - 1, x + 1, groundTop + 1, 1, 'pot', { type: 'static' }, { d: 2 });
    return this.enemy({ type: 'snapjaw', x, y: groundTop + 1 });
  }

  build(meta: Pick<LevelDef, 'name' | 'start' | 'goal' | 'killY' | 'waterY' | 'length'>): LevelDef {
    return {
      ...meta,
      sections: this.sections,
      platforms: this.platforms,
      enemies: this.enemies,
      hazards: this.hazards,
    };
  }
}
