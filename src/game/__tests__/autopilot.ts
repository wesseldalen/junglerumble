import { PLAYER } from '../config';
import type { GameSimulation } from '../GameSimulation';
import type { InputState, PlayerState } from '../types';
import { enemyHitbox } from '../systems/enemySystem';

export interface Wait {
  /** Hold position once the player passes this x… */
  atX: number;
  /** …until this returns true. */
  until: (sim: GameSimulation, p: PlayerState) => boolean;
}

/**
 * A simple reflex bot: runs right, jumps at ledges, walls, spikes, enemies and darts,
 * and waits at scripted spots for timing-based obstacles. Used to prove the level is beatable.
 */
export function createAutopilot(waits: Wait[]) {
  const pending = [...waits].sort((a, b) => a.atX - b.atX);
  let jumpHeld = false;
  let releaseFrames = 0;
  let airTime = 0;
  let holdLimit = 0.6;
  let selfJump = false;
  let edgeWait = 0;
  let stuck = 0;

  return (sim: GameSimulation, p: PlayerState): InputState => {
    const x = p.position.x;
    const feet = p.position.y - PLAYER.halfExtentY;
    airTime = p.isGrounded ? 0 : airTime + 1 / 60;

    // Waiting for a timing window?
    while (pending.length && x >= pending[0].atX && pending[0].until(sim, p)) pending.shift();
    // Crushers: hold back until one has just gone up, then run under it.
    const crusherWait = sim.hazards.some((h) => {
      if (h.def.type !== 'crusher') return false;
      const l = h.def.x - (h.def.w ?? 2.6) / 2;
      if (l - x > 3.2 || l - x < 0.3 || Math.abs((h.def.groundY ?? 0) - feet) > 0.5) return false;
      // Time until it next slams; it must also be clear above our head.
      const upWait = Math.max(0.4, (h.def.period ?? 3.4) - 2.2);
      const clear = h.state === 'up' ? upWait - h.timer : h.state === 'rise' && h.y > feet + 1.6 ? (h.def.y - h.y) / 3 + upWait : 0;
      return clear < 0.65;
    });
    // Snapjaws: hold back until the plant has sunk into its pot, then hop over.
    const snapWait = sim.enemies.some((e) => {
      if (e.def.type !== 'snapjaw' || !e.alive) return false;
      const dx = e.def.x - x;
      if (dx < 1.2 || dx > 3.4 || Math.abs(e.def.y - 1 - feet) > 0.5) return false;
      return e.state === 'rise' || e.state === 'snap' || (e.state === 'hidden' && e.timer > 0.9) || (e.state === 'retract' && e.t > 0.2) || e.state === 'dormant';
    });
    // Spore puffers: wait for the cloud to clear, then go (stomping or hopping it) before the next puff.
    const sporeWait = sim.enemies.some((e) => {
      if (e.def.type !== 'sporecap' || !e.alive) return false;
      const dx = e.x - x;
      if (dx < 0.8 || dx > 4.5 || Math.abs(e.y - feet) > 0.6) return false;
      return e.state === 'charge' || e.state === 'puff' || (e.state === 'cooldown' && e.timer < 0.5);
    });
    // Frogs: never jump while one is in the air (or about to hop) close ahead; go once it sits.
    const frogWait = sim.enemies.some((e) => {
      if (e.def.type !== 'frog' || !e.alive) return false;
      const dx = Math.min(e.x, e.def.x, e.def.x2 ?? e.def.x) - x;
      // Right next to it: stomp it now rather than let it land on us.
      if (dx < 2 || dx > 4.4 || Math.abs(e.def.y - feet) > 0.6) return false;
      return e.state === 'hop' || e.timer > (e.def.period ?? 2) - 0.75 - 0.55;
    });
    const waiting = (pending.length > 0 && x >= pending[0].atX && p.isGrounded) || ((crusherWait || snapWait || sporeWait || frogWait) && p.isGrounded);

    const supportAt = (ax: number) =>
      sim.platforms.some((pl) => {
        if (!pl.enabled) return false;
        // Tilted platforms (seesaws): the surface height under ax.
        const top = pl.y + pl.def.h / 2 + Math.sin(pl.rot) * (ax - pl.x);
        return top - feet < 0.45 && feet - top < 2.5 && ax > pl.x - pl.def.w / 2 && ax < pl.x + pl.def.w / 2;
      });
    const wallAhead = sim.platforms.some((pl) => {
      if (!pl.enabled) return false;
      const top = pl.y + pl.def.h / 2;
      const left = pl.x - pl.def.w / 2;
      return top > feet + 0.4 && top < feet + 6 && left > x && left - x < 1.1 && pl.y - pl.def.h / 2 < feet + 1;
    });
    let barrelHop = false;
    const hazardAhead = sim.hazards.some((h) => {
      // Pop-up spikes are jumped like plain ones, up or not.
      if (h.def.type === 'spikes' || h.def.type === 'popspikes') {
        const l = h.def.x - (h.def.w ?? 2) / 2;
        return Math.abs(h.def.y - feet) < 0.5 && l - x > 0 && l - x < 1.3;
      }
      if (h.def.type === 'thornbush') return Math.abs(h.def.y - feet) < 0.6 && h.def.x - x > 0.8 && h.def.x - x < 2.0;
      if (h.def.type === 'barrels') return (barrelHop = h.barrels.some((bb) => bb.x - x > 0.4 && bb.x - x < 2.6 && Math.abs(bb.y - p.position.y) < 1.2));
      if (h.def.type === 'darttrap') {
        // Only dodge darts that will actually reach us before running out of range.
        // (We keep running into it, so count our own travel until the dart runs out.)
        return h.darts.some((d) => d.x - x > 0 && d.x - x < 2.6 && d.x + d.vx * d.life < x + 0.8 + p.velocity.x * d.life && Math.abs(d.y - p.position.y) < 0.8);
      }
      return false;
    });
    // Rollers can't be stomped or out-jumped while they roll away from us: wait for them to
    // turn, then jump early enough for the closing speed.
    let rollerWait = false;
    const enemyAhead = sim.enemies.some((e) => {
      const hb = enemyHitbox(e);
      if (!hb) return false;
      const ex = hb.box ? hb.box.x : hb.circle!.x;
      const ey = hb.box ? hb.box.y : hb.circle!.y;
      // Hovering over our head (bees on high branches): walk under it.
      if (ey - p.position.y >= 1.2 || p.position.y - ey >= 1.6 || ex - x <= 0.3) return false;
      if (e.def.type === 'roller') {
        // Going away, or about to turn back (it would roll under our landing): let it come.
        if ((e.vx > 0.3 || ex - (e.def.minX ?? ex) < 2.5) && ex - x < 6) {
          rollerWait = true;
          return false;
        }
        const closing = Math.max(0, p.velocity.x - e.vx);
        return ex - x < 1.4 + closing * 0.28;
      }
      return ex - x < 2.2;
    });

    // Somewhere to land within a jump? (Moving platforms may not be there yet: wait for them.)
    // From a moving platform only jump when the landing is close (it may be carrying us away).
    const ground = p.groundId ? sim.platformById.get(p.groundId)?.def.behavior : undefined;
    const riding = ground?.type === 'moving' || ground?.type === 'swing';
    const ridingLift = ground?.type === 'moving' && ground.dy !== 0;
    const reach = riding ? 3.2 : 4.8;
    const landing = sim.platforms.some((pl) => {
      if (!pl.enabled) return false;
      const top = pl.y + pl.def.h / 2;
      const l = pl.x - pl.def.w / 2;
      const r = pl.x + pl.def.w / 2;
      // A moving target may glide away during the jump: only go when it is close.
      const b = pl.def.behavior;
      const near = b.type === 'moving' || b.type === 'swing' ? 3.2 : reach;
      // Lifts: only step on or off when the two are level.
      const level = (b.type === 'moving' && b.dy !== 0) || ridingLift ? Math.abs(top - feet) < 0.6 : true;
      // Swings: only jump for one that is swinging back towards us.
      if (b.type === 'swing' && pl.dx > 0.005 && pl.x > x) return false;
      return level && top - feet < 2.6 && feet - top < 24 && r > x + 1.2 && l < x + near;
    });
    const edge = !(supportAt(x + 0.75) || supportAt(x + 0.6) || supportAt(x + 0.9));
    // Hold at the edge while there's nowhere to land, but not forever (our landing guess can be
    // too cautious): after a while, jump anyway.
    edgeWait = p.isGrounded && edge && !landing ? edgeWait + 1 / 60 : 0;
    // Waiting for a ride (gliding platform, swing) to come back can take a whole period.
    const rideAhead = sim.platforms.some((pl) => (pl.def.behavior.type === 'swing' || pl.def.behavior.type === 'moving') && pl.def.x > x && pl.def.x - x < 10);
    const holdAtEdge = edgeWait > 0 && edgeWait < (rideAhead ? 4.5 : 1.2);
    // Wedged on a corner (pushing forward but not moving): hop free, as a player would.
    stuck = p.isGrounded && !waiting && !rollerWait && Math.abs(p.velocity.x) < 0.3 && !holdAtEdge ? stuck + 1 / 60 : 0;
    // Like a player, it may still jump just after its footing went (coyote time).
    const canJump = p.isGrounded || (p.coyoteTimer > 0 && !p.isJumping);
    const needJump =
      !holdAtEdge &&
      canJump &&
      (stuck > 0.3 ||
      (hazardAhead || (!waiting && (!(supportAt(x + 0.75) || supportAt(x + 0.6) || supportAt(x + 0.9)) || wallAhead || enemyAhead))));

    if (p.isGrounded && !needJump) selfJump = false;
    // Variable jump height: short hops onto close, narrow platforms; full jumps otherwise.
    if (needJump) {
      selfJump = true;
      const target = sim.platforms
        .filter((pl) => pl.enabled && pl.x - pl.def.w / 2 > x + 0.3 && pl.x - pl.def.w / 2 < x + 5)
        .filter((pl) => Math.abs(pl.y + pl.def.h / 2 - feet) < 2.5)
        .sort((a, b) => a.x - b.x)[0];
      const rise = target ? target.y + target.def.h / 2 - feet : 0;
      holdLimit = target && target.def.w < 2.5 && rise < 1.5 && target.x - target.def.w / 2 - x < 3.5 ? 0.16 : 0.6;
      // A rolling barrel only needs a hop (a full jump can overshoot the platform's end).
      if (barrelHop && !edge) holdLimit = 0.2;
    }
    // Keep jump held for full-height jumps and held bounces; release briefly to re-press.
    if (releaseFrames > 0) {
      releaseFrames--;
      jumpHeld = false;
    } else if (needJump && jumpHeld) {
      releaseFrames = 1;
      jumpHeld = false;
    } else if (needJump || (selfJump && !p.isGrounded && airTime < holdLimit)) {
      jumpHeld = true;
    } else {
      jumpHeld = false;
    }
    // Air steering: when descending over a platform, brake so we don't overshoot narrow ones.
    let left = false;
    let right = !waiting && !(rollerWait && p.isGrounded) && !holdAtEdge;
    if (!p.isGrounded && p.velocity.y < 0) {
      const below = sim.platforms.find((pl) => {
        if (!pl.enabled) return false;
        const top = pl.y + pl.def.h / 2;
        return top < feet + 0.05 && top > feet - 5 && x > pl.x - pl.def.w / 2 - 0.2 && x < pl.x + pl.def.w / 2;
      });
      // ...unless we can still carry on to a platform ahead (then braking would drop us between).
      const ahead = sim.platforms.some((pl) => {
        if (!pl.enabled || pl === below) return false;
        const top = pl.y + pl.def.h / 2;
        const l = pl.x - pl.def.w / 2;
        return l > x && l < x + 3 && top < feet - 0.3 && top > feet - 4;
      });
      if (below && below.def.w < 4 && x > below.x - 0.2 && !ahead) {
        right = false;
        left = p.velocity.x > 1;
      }
    }
    return { left, right, sprint: false, jump: jumpHeld, jumpPressed: false };
  };
}
