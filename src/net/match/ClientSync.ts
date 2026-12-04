import { onValue, ref, set } from 'firebase/database';
import type { GameSimulation } from '../../game/GameSimulation';
import { syncCollapse } from '../../game/systems/platformSystem';
import type { InputState, PlayerState } from '../../game/types';
import { serverNow } from '../clock';
import { firebase } from '../firebase';
import { ANIMS, FLAG_FACING_RIGHT, FLAG_GROUNDED, FLAG_JUMPING, FLAG_SPRINT, causeOf, inputBits, isAliveFlag } from '../protocol';
import type { MatchSetup, PlayerSnap, Snapshot } from '../types';

/**
 * Remote runners are drawn a little in the past, so there are snapshots on both sides to blend:
 * the connection's lag plus one gap between snapshots, within these bounds.
 */
const INTERP_MIN_MS = 120;
const INTERP_MAX_MS = 600;
const SNAPSHOT_GAP_MS = 110;
/** Input messages: at most this often while they change, and a heartbeat when they don't. */
const INPUT_MIN_INTERVAL_MS = 66;
const INPUT_HEARTBEAT_MS = 500;
/** Prediction error (m) the client lets slide before easing towards the host's answer. */
const RECONCILE_THRESHOLD = 0.6;
const RECONCILE_SNAP = 5;
/** Snapshots in a row that easing may fail to fix an error (e.g. we fell, the host didn't) before snapping. */
const RECONCILE_PATIENCE = 8;
/** How far (s) a platform's local collapse may start from the host's before it's re-synced. */
const COLLAPSE_TOLERANCE = 0.25;

/**
 * A non-host player's side of a round:
 * - sends its control inputs to the host (throttled, only while they change, plus a heartbeat);
 * - predicts its own runner locally so controls feel instant, and reconciles that prediction with
 *   the host's authoritative snapshots (easing out small differences, snapping big ones);
 * - draws the other runners from the host's snapshots, interpolated between them;
 * - takes eliminations only from the host (its own simulation never decides them).
 */
export class ClientSync {
  private seq = 0;
  private jumps = 0;
  private lastBits = -1;
  private lastJumps = 0;
  private lastSent = 0;
  private buffer: Snapshot[] = [];
  private newest: Snapshot | null = null;
  private reconciled: Snapshot | null = null;
  /** Local prediction history by tick, for comparing against older host states. */
  private history = new Map<number, { x: number; y: number }>();
  /** Server time of the first snapshot that reported each runner out. */
  private deathAt = new Map<string, number>();
  /** Remaining correction to ease into the local runner. */
  private correction = { x: 0, y: 0 };
  /** Snapshots in a row that disagreed with our prediction. */
  private disagreements = 0;
  /** Recent worst snapshot age on arrival (ms), and how far in the past remote runners are drawn. */
  private lag = 0;
  private delay = 0;
  private readonly offs: (() => void)[] = [];

  private readonly code: string;
  private readonly uid: string;
  private readonly match: MatchSetup;
  private readonly sim: GameSimulation;

  constructor(code: string, uid: string, match: MatchSetup, sim: GameSimulation) {
    this.code = code;
    this.uid = uid;
    this.match = match;
    this.sim = sim;
    this.offs.push(
      onValue(ref(firebase().db, `rooms/${code}/snap`), (s) => {
        const snap = s.val() as Snapshot | null;
        if (!snap || snap.r !== match.round) return;
        if (this.newest && snap.k <= this.newest.k) return;
        this.newest = snap;
        const age = Math.max(0, serverNow() - snap.k);
        this.lag = age > this.lag ? age : this.lag + (age - this.lag) * 0.05;
        this.buffer.push(snap);
        if (this.buffer.length > 40) this.buffer.shift();
      }),
    );
  }

  /** Sends the local input when it changed (throttled) or as a heartbeat. */
  sendInput(input: InputState, now: number) {
    const me = this.sim.getPlayer(this.uid);
    if (!me?.isAlive) return;
    if (input.jumpPressed) this.jumps++;
    const bits = inputBits(input);
    const changed = bits !== this.lastBits || this.jumps !== this.lastJumps;
    const due = changed ? now - this.lastSent >= INPUT_MIN_INTERVAL_MS : now - this.lastSent >= INPUT_HEARTBEAT_MS;
    if (!due) return;
    this.lastBits = bits;
    this.lastJumps = this.jumps;
    this.lastSent = now;
    this.seq++;
    void set(ref(firebase().db, `rooms/${this.code}/inputs/${this.uid}`), { r: this.match.round, s: this.seq, b: bits, j: this.jumps }).catch(() => {});
  }

  recordTick(tick: number) {
    const me = this.sim.getPlayer(this.uid);
    if (!me) return;
    this.history.set(tick, { x: me.position.x, y: me.position.y });
    this.history.delete(tick - 240);
  }

  /** Once per frame: place remote runners, apply host verdicts, reconcile the local runner. */
  applyFrame(dt: number) {
    if (!this.newest) return;
    const delay = Math.min(INTERP_MAX_MS, Math.max(INTERP_MIN_MS, this.lag + SNAPSHOT_GAP_MS));
    // Eased, so a change in lag doesn't make the other runners jump.
    this.delay = this.delay ? this.delay + (delay - this.delay) * Math.min(1, dt * 2) : delay;
    this.placeRemotes(dt);
    this.applyVerdicts(this.newest);
    if (this.reconciled !== this.newest) {
      this.reconciled = this.newest;
      this.reconcile(this.newest);
      this.syncPlatforms(this.newest);
    }
    // Ease any outstanding correction into the local runner.
    const me = this.sim.getPlayer(this.uid);
    if (me?.isAlive && (this.correction.x || this.correction.y)) {
      const k = Math.min(1, dt * 12);
      const dx = this.correction.x * k;
      const dy = this.correction.y * k;
      me.position.x += dx;
      me.position.y += dy;
      this.correction.x -= dx;
      this.correction.y -= dy;
      // Snapshots still on their way are compared with past positions: move those too, or the same
      // error would be corrected again and again, throwing the runner back and forth.
      for (const h of this.history.values()) {
        h.x += dx;
        h.y += dy;
      }
      if (Math.abs(this.correction.x) < 0.005 && Math.abs(this.correction.y) < 0.005) this.correction = { x: 0, y: 0 };
    }
  }

  /** Remote runners, interpolated between the two snapshots around (now - delay). */
  private placeRemotes(dt: number) {
    const renderAt = serverNow() - this.delay;
    let a = this.buffer[0];
    let b = this.buffer[this.buffer.length - 1];
    for (let i = 0; i < this.buffer.length - 1; i++) {
      if (this.buffer[i].k <= renderAt && this.buffer[i + 1].k >= renderAt) {
        a = this.buffer[i];
        b = this.buffer[i + 1];
        break;
      }
    }
    const span = b.k - a.k;
    const t = span > 0 ? Math.min(1, Math.max(0, (renderAt - a.k) / span)) : 1;
    for (const id of this.sim.external) {
      const p = this.sim.getPlayer(id);
      const sa = a.p?.[id];
      const sb = b.p?.[id];
      if (!p || !sb) continue;
      applyRemote(p, sa ?? sb, sb, t, dt);
    }
    // The bramble follows the host's.
    this.sim.chase.x = a.c + (b.c - a.c) * t;
    if (this.sim.chase.x > -10) this.sim.chase.active = true;
  }

  /** Eliminations come only from the host. */
  private applyVerdicts(snap: Snapshot) {
    for (const [id, s] of Object.entries(snap.p ?? {})) {
      const p = this.sim.getPlayer(id);
      if (!p || isAliveFlag(s.f) || !p.isAlive) continue;
      if (!this.deathAt.has(id)) this.deathAt.set(id, snap.k);
      // Ours falls right away; remote runners when their interpolated view reaches that moment.
      if (id === this.uid) {
        p.position.x = s.x;
        p.position.y = s.y;
        this.sim.forceEliminate(p, causeOf(s));
      } else if (this.sim.external.has(id) && serverNow() - this.delay >= this.deathAt.get(id)!) {
        p.position.x = s.x;
        p.position.y = s.y;
        this.sim.forceEliminate(p, causeOf(s));
      }
    }
  }

  /**
   * Platforms other runners made collapse: remote runners don't move through this simulation, so
   * their weight never triggers anything here. Follow the host's collapse timeline instead.
   */
  private syncPlatforms(snap: Snapshot) {
    for (const [id, startedAt] of Object.entries(snap.w ?? {})) {
      const plat = this.sim.platformById.get(id);
      if (plat && Math.abs(plat.cycleStart - startedAt) > COLLAPSE_TOLERANCE) syncCollapse(this.sim, plat, startedAt);
    }
  }

  /**
   * Compares the host's position for our runner with where we predicted we were when the host
   * computed it: the host applies our inputs one trip later, so its state at sim time t matches
   * our prediction from about one one-way trip earlier.
   */
  private reconcile(snap: Snapshot) {
    const me = this.sim.getPlayer(this.uid);
    const host = snap.p?.[this.uid];
    if (!me?.isAlive || !host || !isAliveFlag(host.f)) return;
    const oneWay = Math.min(0.5, Math.max(0, (serverNow() - snap.k) / 1000));
    const tick = Math.round((snap.t - oneWay) * 60);
    const past = this.history.get(tick);
    if (!past) return;
    const ex = host.x - past.x;
    const ey = host.y - past.y;
    const err = Math.hypot(ex, ey);
    this.disagreements = err > RECONCILE_THRESHOLD ? this.disagreements + 1 : 0;
    if (err > RECONCILE_SNAP || this.disagreements > RECONCILE_PATIENCE) {
      // Take the host's state as it is (an offset could leave us under the ground it stands on).
      me.position.x = host.x;
      me.position.y = host.y;
      me.velocity.x = host.u;
      me.velocity.y = host.v;
      me.isGrounded = !!(host.f & FLAG_GROUNDED);
      me.groundId = null;
      this.correction = { x: 0, y: 0 };
      this.disagreements = 0;
      // Positions from before the snap say nothing about the new prediction.
      this.history.clear();
    } else if (err > RECONCILE_THRESHOLD) {
      this.correction = { x: ex, y: ey };
    }
  }

  dispose() {
    this.offs.forEach((off) => off());
  }
}

/** Sets a remote runner from two snapshots blended at t. */
function applyRemote(p: PlayerState, a: PlayerSnap, b: PlayerSnap, t: number, dt: number) {
  if (!p.isAlive) return;
  p.position.x = a.x + (b.x - a.x) * t;
  p.position.y = a.y + (b.y - a.y) * t;
  p.velocity.x = b.u;
  p.velocity.y = b.v;
  p.facing = b.f & FLAG_FACING_RIGHT ? 1 : -1;
  p.isGrounded = !!(b.f & FLAG_GROUNDED);
  p.isSprinting = !!(b.f & FLAG_SPRINT);
  p.isJumping = !!(b.f & FLAG_JUMPING);
  const anim = ANIMS[b.a] ?? 'idle';
  if (anim !== p.currentAnimation) {
    p.currentAnimation = anim;
    p.animationTime = 0;
  } else p.animationTime += dt;
  p.stats.maxX = Math.max(p.stats.maxX, p.stats.startX + b.m);
}
