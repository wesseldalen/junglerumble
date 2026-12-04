import { GameSimulation } from '../../game/GameSimulation';
import { inputManager } from '../../game/input/InputManager';
import { EndlessGenerator } from '../../game/level/endless';
import { worldForRace } from '../../game/level/worlds';
import { SimplePhysics } from '../../game/physics/SimplePhysics';
import { serverNow } from '../clock';
import type { MatchSetup, RosterEntry } from '../types';
import { ClientSync } from './ClientSync';
import { HostAuthority } from './HostAuthority';

/** Fixed simulation rate shared by every client. */
const TICK_RATE = 60;
const DT = 1 / TICK_RATE;
/** Most steps run in one frame when catching up; beyond that the session skips ahead. */
const MAX_CATCH_UP = 8;
/** Spawn spacing so runners don't start on top of each other. */
const SPAWN_SPACING = 0.55;

/**
 * One multiplayer round on this device. Every client builds the same world from the round's seed
 * and steps it at a fixed rate on the shared server clock, starting at `startAt`, so the world
 * (moving platforms, hazards, the bramble) lines up on every screen. The host's simulation is the
 * authoritative one (HostAuthority); everyone else predicts their own runner and follows the
 * host for the rest (ClientSync).
 */
export class MatchSession {
  readonly sim: GameSimulation;
  readonly roster: [string, RosterEntry][];
  readonly host: HostAuthority | null;
  readonly client: ClientSync | null;
  /** Steps taken since the start. */
  ticks = 0;
  /** Seconds until the start (positive during the countdown). */
  countdown = 0;
  /** A jump press sampled on a frame that ran no step (applied on the next one). */
  private pendingJump = false;
  readonly code: string;
  readonly uid: string;
  readonly match: MatchSetup;

  constructor(code: string, uid: string, match: MatchSetup, isHost: boolean) {
    this.code = code;
    this.uid = uid;
    this.match = match;
    // Race N of a series is set in world N (everyone derives the same one from the race).
    const gen = new EndlessGenerator(match.seed, worldForRace(match.race ?? 1));
    this.sim = new GameSimulation(gen.level, { chase: true, generator: gen, authority: isHost });
    this.roster = Object.entries(match.roster).sort((a, b) => a[1].s - b[1].s);
    this.roster.forEach(([id], i) => {
      this.sim.addPlayer(id, -i * SPAWN_SPACING);
      if (!isHost && id !== uid) this.sim.external.add(id);
    });
    this.sim.attachPhysics(new SimplePhysics());
    this.host = isHost ? new HostAuthority(code, uid, match, this.sim) : null;
    this.client = isHost ? null : new ClientSync(code, uid, match, this.sim);
  }

  get playing() {
    return this.roster.some(([id]) => id === this.uid);
  }

  /**
   * Advances the round to the shared clock. Called once per rendered frame, or (for a host whose
   * tab is hidden, when browsers stop rendering) from a slow background timer with a bigger
   * catch-up allowance, so the round keeps running for everyone else.
   */
  tick(frameDt: number, maxCatchUp = MAX_CATCH_UP) {
    const now = serverNow();
    this.countdown = (this.match.startAt - now) / 1000;
    if (this.countdown > 0) {
      inputManager.clearPresses();
      return;
    }
    const input = inputManager.sample();
    this.pendingJump ||= input.jumpPressed;
    const target = Math.floor(((now - this.match.startAt) / 1000) * TICK_RATE);
    // Far behind (tab was hidden, long hitch): the runners skip that time, but the world must still
    // live through it, or this device's platforms and clock would be off for the rest of the round.
    if (target - this.ticks > Math.max(TICK_RATE, maxCatchUp)) {
      this.sim.fastForward(target - maxCatchUp - this.ticks, DT);
      this.ticks = target - maxCatchUp;
    }
    while (this.ticks < target) {
      this.sim.setInput(this.uid, { ...input, jumpPressed: this.pendingJump });
      this.pendingJump = false;
      this.host?.beforeStep();
      this.sim.step(DT);
      this.ticks++;
      this.host?.afterStep(now);
      this.client?.recordTick(this.ticks);
    }
    this.host?.maybePublish(now);
    this.client?.sendInput(input, now);
    this.client?.applyFrame(frameDt);
  }

  dispose() {
    this.host?.dispose();
    this.client?.dispose();
    this.sim.detachPhysics();
  }
}
