import { CHASE, PLAYER } from './config';
import type { EndlessGenerator, LevelChunk } from './level/endless';
import type { LevelDef } from './level/types';
import type { PhysicsAdapter } from './physics/PhysicsAdapter';
import { createEnemyRuntime, updateEnemies } from './systems/enemySystem';
import { createHazardRuntime, updateHazards } from './systems/hazardSystem';
import { createPlatformRuntime, onPlayerBump, onPlayerStand, updatePlatforms } from './systems/platformSystem';
import { createPlayerState, updatePlayer } from './systems/playerSystem';
import { resolvePlayerInteractions, updateChase } from './systems/rulesSystem';
import {
  EMPTY_INPUT,
  type DeathCause,
  type ChaseState,
  type EnemyRuntime,
  type GameEvent,
  type GameStatus,
  type HazardRuntime,
  type InputState,
  type PlatformRuntime,
  type PlayerState,
} from './types';

export interface SimulationOptions {
  chase: boolean;
  /** Endless mode: generates the level ahead of the players and forgets it behind them. */
  generator?: EndlessGenerator;
  /**
   * Whether this simulation decides eliminations (default true). A multiplayer client predicts
   * its own movement but leaves life and death to the host: see `forceEliminate`.
   */
  authority?: boolean;
}

/** How far ahead of the leading player the level is generated, and kept behind the last one. */
const GENERATE_AHEAD = 70;
const KEEP_BEHIND = 45;

export type GameEventListener = (event: GameEvent, sim: GameSimulation) => void;

export const LOCAL_PLAYER_ID = 'local';

/**
 * The authoritative game simulation. Owns all gameplay state and advances it with `step`.
 * Knows nothing about React or rendering; physics is accessed through a PhysicsAdapter.
 *
 * Multiplayer later: add more players with `addPlayer`, feed each one an InputState via
 * `setInput`, and replicate the state objects. Nothing here assumes a single player.
 */
export class GameSimulation {
  readonly level: LevelDef;
  readonly options: SimulationOptions;
  physics: PhysicsAdapter | null = null;

  /** Run time while the game is running (the survival timer). */
  time = 0;
  /** Always-advancing clock for platforms/enemies, keeps the world alive after game over. */
  worldTime = 0;
  status: GameStatus = 'running';

  readonly players = new Map<string, PlayerState>();
  platforms: PlatformRuntime[];
  readonly platformById = new Map<string, PlatformRuntime>();
  enemies: EnemyRuntime[];
  hazards: HazardRuntime[];
  /** Bumped whenever platforms, enemies or hazards are added or removed (renderers re-sync). */
  worldVersion = 0;
  readonly chase: ChaseState;

  private readonly inputs = new Map<string, InputState>();
  /**
   * Players whose state is driven from outside (remote players on a multiplayer client, set from
   * the host's snapshots): not moved, collided or ruled on by this simulation.
   */
  readonly external = new Set<string>();
  private readonly listeners = new Set<GameEventListener>();
  private pending: GameEvent[] = [];

  constructor(level: LevelDef, options: SimulationOptions) {
    this.level = level;
    this.options = options;
    this.platforms = level.platforms.map(createPlatformRuntime);
    for (const p of this.platforms) this.platformById.set(p.def.id, p);
    this.enemies = level.enemies.map(createEnemyRuntime);
    this.hazards = level.hazards.map(createHazardRuntime);
    this.chase = { enabled: options.chase, active: false, x: level.start.x - CHASE.startOffset, speed: 0 };
  }

  attachPhysics(physics: PhysicsAdapter) {
    this.physics = physics;
    for (const p of this.platforms) physics.addPlatform(p.def);
    for (const p of this.players.values()) physics.addPlayer(p.id, p.position);
  }

  detachPhysics() {
    this.physics?.dispose();
    this.physics = null;
  }

  addPlayer(id: string, offsetX = 0) {
    const p = createPlayerState(id, this.level.start.x + offsetX, this.level.start.y);
    this.players.set(id, p);
    this.physics?.addPlayer(id, p.position);
    return p;
  }

  getPlayer(id: string) {
    return this.players.get(id);
  }

  setInput(id: string, input: InputState) {
    this.inputs.set(id, input);
  }

  inputFor(id: string): InputState {
    return this.inputs.get(id) ?? EMPTY_INPUT;
  }

  on(listener: GameEventListener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: GameEvent) {
    this.pending.push(event);
  }

  onPlayerStand(player: PlayerState, platformId: string) {
    const plat = this.platformById.get(platformId);
    if (plat) onPlayerStand(this, player, plat);
  }

  onPlayerBump(_player: PlayerState, platformId: string) {
    const plat = this.platformById.get(platformId);
    if (plat) onPlayerBump(this, plat);
  }

  /** Whether any player overlaps a platform's volume (used before re-enabling respawned platforms). */
  anyPlayerInside(plat: PlatformRuntime) {
    for (const p of this.players.values()) {
      if (
        Math.abs(p.position.x - plat.def.x) < plat.def.w / 2 + PLAYER.radius &&
        Math.abs(p.position.y - plat.def.y) < plat.def.h / 2 + PLAYER.halfExtentY
      )
        return true;
    }
    return false;
  }

  step(dt: number, silent = false) {
    this.worldTime += dt;
    if (this.status === 'running') this.time += dt;

    updatePlatforms(this, dt);
    for (const p of this.players.values()) if (!this.external.has(p.id)) updatePlayer(this, p, this.inputFor(p.id), dt);
    updateEnemies(this, dt);
    updateHazards(this, dt);
    updateChase(this, dt);
    for (const p of this.players.values()) {
      if (this.external.has(p.id)) continue;
      resolvePlayerInteractions(this, p);
      this.updateProgress(p);
    }
    this.updateStatus();
    this.streamWorld();
    if (silent) this.pending = [];
    this.flush();
  }

  /**
   * Runs the world ahead without its players (after a stall): they, and the bramble chasing them,
   * stay where they were, riding along with the platform they stand on. Makes no sound or effects.
   */
  fastForward(steps: number, dt: number) {
    const external = [...this.external];
    const chaseX = this.chase.x;
    const riders = [...this.players.values()].flatMap((p) => {
      const plat = p.groundId ? this.platformById.get(p.groundId) : undefined;
      return plat && !this.external.has(p.id) ? [{ p, plat, x: plat.x, y: plat.y }] : [];
    });
    this.flush();
    for (const id of this.players.keys()) this.external.add(id);
    for (let i = 0; i < steps; i++) {
      this.step(dt, true);
      this.chase.x = chaseX;
    }
    this.external.clear();
    for (const id of external) this.external.add(id);
    for (const r of riders) {
      if (!r.plat.enabled || r.plat.phase === 'falling') continue;
      r.p.position.x += r.plat.x - r.x;
      r.p.position.y += r.plat.y - r.y;
    }
  }

  /** Whether this simulation may eliminate players by itself. */
  get authoritative() {
    return this.options.authority !== false;
  }

  /** Applies an elimination decided elsewhere (the multiplayer host). */
  forceEliminate(p: PlayerState, cause: DeathCause) {
    if (!p.isAlive) return;
    p.isAlive = false;
    p.eliminatedBy = cause;
    p.velocity.x = 0;
    p.velocity.y = 0;
    this.emit({ type: 'eliminated', playerId: p.id, cause, x: p.position.x, y: p.position.y });
  }

  /** Adds a generated chunk to the running world. */
  addChunk(c: LevelChunk) {
    for (const def of c.platforms) {
      const p = createPlatformRuntime(def);
      this.platforms.push(p);
      this.platformById.set(def.id, p);
      this.physics?.addPlatform(def);
    }
    this.enemies.push(...c.enemies.map(createEnemyRuntime));
    this.hazards.push(...c.hazards.map(createHazardRuntime));
    this.worldVersion++;
  }

  /** Endless mode: generate ahead of the leader, drop everything far behind the last player. */
  private streamWorld() {
    const gen = this.options.generator;
    if (!gen) return;
    let lead = -Infinity;
    let tail = Infinity;
    for (const p of this.players.values()) {
      lead = Math.max(lead, p.position.x);
      tail = Math.min(tail, p.position.x);
    }
    if (!Number.isFinite(lead)) return;
    if (gen.generatedTo < lead + GENERATE_AHEAD) this.addChunk(gen.extendTo(lead + GENERATE_AHEAD + 16));
    const cut = tail - KEEP_BEHIND;
    const old = (x: number, w = 0) => x + w / 2 < cut;
    if (this.platforms.length && old(this.platforms[0].def.x, this.platforms[0].def.w)) {
      const gone = this.platforms.filter((p) => old(p.def.x, p.def.w));
      for (const p of gone) {
        this.physics?.removePlatform(p.def.id);
        this.platformById.delete(p.def.id);
      }
      this.platforms = this.platforms.filter((p) => !old(p.def.x, p.def.w));
      this.enemies = this.enemies.filter((e) => !old(e.def.maxX ?? e.def.x) || e.x > cut);
      this.hazards = this.hazards.filter((h) => !old(h.def.x, h.def.w ?? 0));
      const lvl = this.level;
      lvl.platforms.splice(0, lvl.platforms.length, ...lvl.platforms.filter((d) => !old(d.x, d.w)));
      lvl.enemies.splice(0, lvl.enemies.length, ...lvl.enemies.filter((d) => !old(d.maxX ?? d.x)));
      lvl.hazards.splice(0, lvl.hazards.length, ...lvl.hazards.filter((d) => !old(d.x, d.w ?? 0)));
      this.worldVersion++;
    }
  }

  private updateProgress(p: PlayerState) {
    const sections = this.level.sections;
    let idx = p.sectionIndex;
    while (idx < sections.length - 1 && p.position.x >= sections[idx + 1].startX) idx++;
    if (idx !== p.sectionIndex) {
      p.sectionIndex = idx;
      this.emit({ type: 'section', playerId: p.id, index: idx, name: sections[idx].name });
    }
  }

  private updateStatus() {
    if (this.status !== 'running') return;
    const all = [...this.players.values()];
    if (all.length === 0) return;
    if (all.some((p) => p.hasFinished)) this.status = 'victory';
    else if (all.every((p) => !p.isAlive)) this.status = 'eliminated';
  }

  private flush() {
    if (!this.pending.length) return;
    const events = this.pending;
    this.pending = [];
    for (const e of events) for (const l of this.listeners) l(e, this);
  }
}

export function distanceOf(p: PlayerState) {
  return Math.max(0, Math.floor(p.stats.maxX - p.stats.startX));
}
