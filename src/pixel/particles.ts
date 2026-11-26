import { PPM, rect, type Ctx, type View } from './gfx';

export type ParticleKind = 'dust' | 'leaf' | 'sparkle' | 'spore' | 'splash' | 'debris' | 'thorn';

interface Spec {
  colors: string[];
  /** Square size in pixels. */
  size: [number, number];
  life: [number, number];
  speed: [number, number];
  gravity: number;
  drag: number;
  up: number;
}

const SPECS: Record<ParticleKind, Spec> = {
  dust: { colors: ['#e8dcc0', '#d8c8a8', '#bfae8c'], size: [2, 3], life: [0.3, 0.6], speed: [1, 3.5], gravity: -1, drag: 3, up: 0.6 },
  leaf: { colors: ['#5fc443', '#78d050', '#4caf3a', '#9ae070'], size: [1, 2], life: [0.6, 1.2], speed: [1.5, 3.5], gravity: 4, drag: 2.5, up: 3 },
  sparkle: { colors: ['#fff6a0', '#ffd24a', '#ffffff'], size: [1, 2], life: [0.35, 0.8], speed: [2, 6], gravity: 2, drag: 3, up: 1 },
  spore: { colors: ['#b6ff5a', '#8aff4a', '#d8ff9a', '#c47af0'], size: [2, 3], life: [0.6, 1.2], speed: [1, 3], gravity: -0.8, drag: 1.5, up: 1.5 },
  splash: { colors: ['#bff4ff', '#8ad8e8', '#ffffff'], size: [1, 3], life: [0.4, 0.8], speed: [3, 7], gravity: 18, drag: 0.5, up: 7 },
  debris: { colors: ['#8a8474', '#6a665a', '#a49c86', '#a8642e'], size: [2, 3], life: [0.5, 1.0], speed: [3, 7], gravity: 22, drag: 0.5, up: 5 },
  thorn: { colors: ['#4a2466', '#7a3a9a', '#2b1238'], size: [2, 3], life: [0.5, 1], speed: [2, 6], gravity: 10, drag: 1, up: 3 },
};

const MAX = 700;

interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: ParticleKind;
}

/** Square-pixel particles in world space. */
class Particles {
  private items: P[] = [];
  /** Multiplier on emitted counts (low quality halves them). */
  density = 1;

  emit(kind: ParticleKind, x: number, y: number, _z: number, count: number, opts: { speedMul?: number } = {}) {
    const s = SPECS[kind];
    const n = Math.max(1, Math.round(count * this.density));
    for (let i = 0; i < n; i++) {
      if (this.items.length >= MAX) this.items.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = (s.speed[0] + Math.random() * (s.speed[1] - s.speed[0])) * (opts.speedMul ?? 1);
      const life = s.life[0] + Math.random() * (s.life[1] - s.life[0]);
      this.items.push({
        x: x + (Math.random() - 0.5) * 0.3,
        y: y + Math.random() * 0.2,
        vx: Math.cos(a) * sp,
        vy: Math.abs(Math.sin(a)) * sp * 0.5 + s.up * Math.random(),
        life,
        max: life,
        size: s.size[0] + Math.floor(Math.random() * (s.size[1] - s.size[0] + 1)),
        color: s.colors[Math.floor(Math.random() * s.colors.length)],
        kind,
      });
    }
  }

  update(dt: number) {
    for (const p of this.items) {
      const s = SPECS[p.kind];
      p.life -= dt;
      const drag = Math.exp(-s.drag * dt);
      p.vx *= drag;
      p.vy = p.vy * drag - s.gravity * dt;
      if (p.kind === 'leaf') p.vx += Math.sin(p.life * 12) * dt * 6;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (this.items.length && this.items.some((p) => p.life <= 0)) this.items = this.items.filter((p) => p.life > 0);
  }

  draw(ctx: Ctx, v: View) {
    for (const p of this.items) {
      const t = p.life / p.max;
      // Shrink in whole pixels as they fade; sparkles twinkle.
      const size = t < 0.3 ? Math.max(1, p.size - 1) : p.size;
      if (p.kind === 'sparkle' && t < 0.5 && Math.random() < 0.3) continue;
      const sx = Math.round(p.x * PPM) - v.px + (v.w >> 1);
      const sy = v.py - Math.round(p.y * PPM) + (v.h >> 1);
      rect(ctx, sx - (size >> 1), sy - (size >> 1), size, size, p.color);
    }
  }

  clear() {
    this.items = [];
  }
}

export const fx = new Particles();
