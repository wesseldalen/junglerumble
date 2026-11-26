import { damp } from '../game/math';

/** Screen-shake "trauma" (0..1). Shake strength is trauma², so small hits stay subtle. */
export const cameraShake = {
  trauma: 0,
  enabled: true,
  add(amount: number) {
    if (this.enabled) this.trauma = Math.min(1, this.trauma + amount);
  },
};

export interface CameraTarget {
  x: number;
  /** Feet height. */
  y: number;
  vx: number;
  facing: number;
  grounded: boolean;
  alive: boolean;
}

/**
 * Side-scrolling platformer camera: follows horizontally with look-ahead, and vertically
 * re-anchors on landing, only tracking big jumps / falls while in the air.
 */
export class Camera {
  x = 0;
  y = 0;
  /** Shake offset in whole pixels. */
  shakeX = 0;
  shakeY = 0;
  private look = 3;
  private anchor = 0;
  private init = false;
  private time = 0;

  constructor(private readonly minX: number) {}

  update(t: CameraTarget, rawDt: number) {
    const dt = Math.min(rawDt, 1 / 20);
    this.time += dt;
    if (!this.init) {
      this.init = true;
      this.x = t.x + 3;
      this.anchor = t.y;
      this.y = t.y + 3;
    }
    if (t.alive) {
      if (t.grounded) this.anchor = damp(this.anchor, t.y, 6, dt);
      else if (t.y < this.anchor) this.anchor = t.y;
      else if (t.y > this.anchor + 3.2) this.anchor = t.y - 3.2;
    }
    const lookTarget = t.alive ? t.facing * 3.2 + t.vx * 0.22 : 0;
    this.look = damp(this.look, lookTarget, 1.8, dt);
    this.x = damp(this.x, Math.max(this.minX, t.x + this.look), 5, dt);
    this.y = damp(this.y, this.anchor + 3, t.alive ? 3.2 : 1.5, dt);

    cameraShake.trauma = Math.max(0, cameraShake.trauma - dt * 1.6);
    const shake = cameraShake.trauma * cameraShake.trauma;
    this.shakeX = Math.round(shake * 8 * (Math.sin(this.time * 37) + Math.sin(this.time * 61) * 0.5));
    this.shakeY = Math.round(shake * 6 * (Math.cos(this.time * 41) + Math.sin(this.time * 73) * 0.5));
  }
}
