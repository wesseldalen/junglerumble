import { PLAYER } from '../config';
import type { PlatformDef } from '../level/types';
import type { Vec2 } from '../math';
import type { MoveResult, PhysicsAdapter } from './PhysicsAdapter';

/**
 * Tiny 2D collision for a side-scroller, replacing a full 3D physics engine (and its large
 * WebAssembly download). Players are axis-aligned boxes; platforms are boxes that may be
 * rotated a little (seesaws): their walkable top follows the slope.
 *
 * Movement is resolved axis by axis with swept tests (no tunnelling at any speed the game
 * uses): horizontal first, with automatic step-up onto low ledges, then vertical (landing on
 * tops, bumping into undersides), then a short snap down to keep runners glued to the ground
 * when walking down slopes or onto slightly lower platforms.
 */

interface Body {
  def: PlatformDef;
  x: number;
  y: number;
  rot: number;
  enabled: boolean;
}

const HW = PLAYER.radius;
const HH = PLAYER.halfExtentY;
const SKIN = PLAYER.skin;
/** Ledges up to this high are stepped onto instead of blocking. */
const STEP_UP = 0.35;
const SNAP = 0.12;
/** Horizontal overlap needed to stand on / bump into something. */
const EDGE = 0.02;

export class SimplePhysics implements PhysicsAdapter {
  private readonly players = new Set<string>();
  private readonly bodies = new Map<string, Body>();
  private list: Body[] = [];
  private readonly lastGround = new Map<string, string | null>();

  addPlayer(id: string) {
    this.players.add(id);
  }

  removePlayer(id: string) {
    this.players.delete(id);
    this.lastGround.delete(id);
  }

  addPlatform(def: PlatformDef) {
    const b: Body = { def, x: def.x, y: def.y, rot: 0, enabled: true };
    this.bodies.set(def.id, b);
    this.list.push(b);
  }

  removePlatform(id: string) {
    const b = this.bodies.get(id);
    if (!b) return;
    this.bodies.delete(id);
    this.list = this.list.filter((q) => q !== b);
    for (const [pid, g] of this.lastGround) if (g === id) this.lastGround.set(pid, null);
  }

  setPlatformPose(id: string, x: number, y: number, rot: number) {
    const b = this.bodies.get(id);
    if (!b) return;
    b.x = x;
    b.y = y;
    b.rot = rot;
  }

  setPlatformEnabled(id: string, enabled: boolean) {
    const b = this.bodies.get(id);
    if (b) b.enabled = enabled;
  }

  dispose() {
    this.players.clear();
    this.bodies.clear();
    this.list = [];
    this.lastGround.clear();
  }

  /** Half width of the body's footprint along x (a rotated box is a little narrower). */
  private halfW(b: Body) {
    return (b.def.w / 2) * Math.cos(b.rot);
  }

  /** Height of the walkable top surface at x (follows the slope of rotated platforms). */
  private topAt(b: Body, x: number) {
    const hw = this.halfW(b);
    const cx = Math.min(b.x + hw, Math.max(b.x - hw, x));
    return b.y + (cx - b.x) * Math.tan(b.rot) + b.def.h / 2 / Math.cos(b.rot);
  }

  /** Underside height at x. */
  private bottomAt(b: Body, x: number) {
    return this.topAt(b, x) - b.def.h / Math.cos(b.rot);
  }

  private overlapsX(b: Body, x: number) {
    const hw = this.halfW(b);
    return x + HW - EDGE > b.x - hw && x - HW + EDGE < b.x + hw;
  }

  movePlayer(id: string, from: Vec2, desired: Vec2, carry: Vec2): MoveResult {
    // Platforms already moved this step: ride along with ours first, then resolve from there.
    let x = from.x + carry.x;
    let y = from.y + carry.y;
    let hitWall = false;
    let hitCeiling = false;
    let ceilingId: string | null = null;
    let grounded = false;
    let groundId: string | null = null;

    // ── Already a little inside something (spawned in it, or a lift rose into us)? Pop up on top.
    for (const b of this.list) {
      if (!b.enabled || !this.overlapsX(b, x)) continue;
      const top = this.topAt(b, x);
      const up = top - (y - HH);
      if (up > 0 && up <= 0.75 && y + HH > this.bottomAt(b, x)) y += up + SKIN;
    }

    // ── Horizontal, with step-up onto low ledges.
    if (desired.x !== 0) {
      let nx = x + desired.x;
      const feet = y - HH;
      const head = y + HH;
      for (const b of this.list) {
        if (!b.enabled) continue;
        const hw = this.halfW(b);
        const left = b.x - hw;
        const right = b.x + hw;
        // Only bodies we'd newly run into from the side. (Not the one we already overlap, e.g.
        // stand on: on a tilted seesaw its raised end would otherwise lift us off it.)
        const inside = nx + HW > left && nx - HW < right;
        if (!inside || (x + HW > left && x - HW < right)) continue;
        const top = this.topAt(b, desired.x > 0 ? left : right);
        const bottom = Math.min(this.bottomAt(b, left), this.bottomAt(b, right));
        if (feet >= top - 1e-4 || head <= bottom + 1e-4) continue; // above or below it
        if (top - feet <= STEP_UP && head + (top - feet) < this.ceilingAbove(nx, y)) {
          y += top - feet + SKIN; // step up onto it
          continue;
        }
        if (desired.x > 0 && x + HW <= left + 1e-3) nx = Math.min(nx, left - HW - SKIN * 0.5);
        else if (desired.x < 0 && x - HW >= right - 1e-3) nx = Math.max(nx, right + HW + SKIN * 0.5);
      }
      const moved = nx - x;
      hitWall = Math.abs(moved) < Math.abs(desired.x) * 0.5;
      x = nx;
    }

    // ── Vertical: land on tops, bump undersides.
    const ny = y + desired.y;
    let resolvedY = ny;
    for (const b of this.list) {
      if (!b.enabled || !this.overlapsX(b, x)) continue;
      if (desired.y <= 0) {
        const top = this.topAt(b, x);
        const feetBefore = y - HH;
        const feetAfter = resolvedY - HH;
        if (feetBefore >= top - 0.05 && feetAfter < top + SKIN) {
          resolvedY = top + HH + SKIN;
          grounded = true;
          groundId = b.def.id;
        }
      } else {
        const bottom = this.bottomAt(b, x);
        const headBefore = y + HH;
        const headAfter = resolvedY + HH;
        if (headBefore <= bottom + 0.05 && headAfter > bottom) {
          resolvedY = bottom - HH - SKIN * 0.5;
          hitCeiling = true;
          ceilingId = b.def.id;
        }
      }
    }
    y = resolvedY;

    // ── Snap down onto ground just below (walking off onto a slightly lower surface).
    if (!grounded && desired.y <= 0) {
      let best = -Infinity;
      for (const b of this.list) {
        if (!b.enabled || !this.overlapsX(b, x)) continue;
        const top = this.topAt(b, x);
        const gap = y - HH - top;
        if (gap >= -0.05 && gap <= SNAP + SKIN && top > best) {
          best = top;
          groundId = b.def.id;
        }
      }
      if (best > -Infinity) {
        y = best + HH + SKIN;
        grounded = true;
      }
    }
    if (grounded && groundId === null) groundId = this.lastGround.get(id) ?? null;
    this.lastGround.set(id, grounded ? groundId : null);

    return {
      dx: x - from.x,
      dy: y - from.y,
      grounded,
      groundId,
      hitCeiling,
      ceilingId,
      hitWall,
    };
  }

  /** Lowest underside above the player at x (for checking there's headroom to step up). */
  private ceilingAbove(x: number, y: number) {
    let c = Infinity;
    for (const b of this.list) {
      if (!b.enabled || !this.overlapsX(b, x)) continue;
      const bottom = this.bottomAt(b, x);
      if (bottom >= y + HH - 1e-3) c = Math.min(c, bottom);
    }
    return c;
  }
}
