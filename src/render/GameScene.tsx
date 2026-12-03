import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../audio/AudioEngine';
import { PLAYER } from '../game/config';
import { GameSimulation, LOCAL_PLAYER_ID, distanceOf } from '../game/GameSimulation';
import { inputManager } from '../game/input/InputManager';
import { EndlessGenerator } from '../game/level/endless';
import { WORLDS, activeWorld, type WorldId } from '../game/level/worlds';
import { clamp } from '../game/math';
import { SimplePhysics } from '../game/physics/SimplePhysics';
import { useGame } from '../game/state/gameStore';
import { useSettings } from '../game/state/settingsStore';
import { useStats } from '../game/state/statsStore';
import type { GameEvent, PlayerState } from '../game/types';
import { CameraRig, cameraShake, type CameraTarget } from './camera/CameraRig';
import { fx } from './effects/Particles';
import { Bramble } from './entities/Bramble';
import { EnemyViews } from './entities/EnemyViews';
import { HazardViews } from './entities/HazardViews';
import { PlatformViews } from './entities/PlatformViews';
import { CharacterModel } from './characters/CharacterModel';
import { Voxelize } from './voxel/voxelize';
import type { CharacterPose } from './characters/types';
import { BIOMES } from './world/biomes';
import { ZoneGates } from './world/ZoneGates';

/** Advances the simulation once per rendered frame (paused while the game is paused). */
function SimulationRunner({ sim }: { sim: GameSimulation }) {
  const last = useRef<number | null>(null);
  const paused = useRef(false);

  useEffect(() => {
    sim.attachPhysics(new SimplePhysics());
    return () => sim.detachPhysics();
  }, [sim]);

  useFrame(() => {
    if (paused.current || !sim.physics) return;
    const now = performance.now();
    // Clamp so a hitch or tab switch can never tunnel the player through the world.
    const dt = last.current === null ? 1 / 60 : clamp((now - last.current) / 1000, 1 / 240, 1 / 30);
    last.current = now;
    sim.setInput(LOCAL_PLAYER_ID, inputManager.sample());
    sim.step(dt);
  });

  // Reset the clock whenever stepping pauses so resuming doesn't produce one huge step.
  const phase = useGame((s) => s.phase);
  useEffect(() => {
    paused.current = phase === 'paused';
    last.current = null;
    if (phase === 'playing') inputManager.clearPresses();
  }, [phase]);
  return null;
}

/** Ground height under a point, for the character's blob shadow. */
function groundBelow(sim: GameSimulation, x: number, feet: number) {
  let best: number | null = null;
  for (const p of sim.platforms) {
    if (!p.enabled || Math.abs(x - p.x) > p.def.w / 2) continue;
    const top = p.y + p.def.h / 2;
    if (top <= feet + 0.15 && (best === null || top > best)) best = top;
  }
  return best;
}

export function toPose(sim: GameSimulation, p: PlayerState, pose: CharacterPose): CharacterPose {
  const feet = p.position.y - PLAYER.halfExtentY - PLAYER.skin;
  pose.x = p.position.x;
  pose.y = feet;
  pose.vx = p.velocity.x;
  pose.vy = p.velocity.y;
  pose.grounded = p.isGrounded;
  pose.anim = p.currentAnimation;
  pose.animTime = p.animationTime;
  pose.facing = p.facing;
  pose.sprinting = p.isSprinting;
  pose.shadowY = groundBelow(sim, p.position.x, feet);
  return pose;
}

export interface FeedbackOptions {
  /** The player whose view this is (sounds are placed around them). */
  localId: string;
  /**
   * Multiplayer: other runners' events only make sound nearby, and the run's end is the host's
   * call (no local game-over or records).
   */
  versus?: boolean;
  /**
   * Whose surroundings shake the screen and make sound: by default the local player, but once
   * they're out of a versus round, the runner the camera follows (their body stays behind).
   * Keep it stable (useCallback): a new function re-subscribes the feedback.
   */
  viewpoint?: () => PlayerState | null | undefined;
}

/** Translates simulation events into sound, particles, camera shake and UI. */
export function useEventFeedback(sim: GameSimulation, { localId, versus = false, viewpoint }: FeedbackOptions = { localId: LOCAL_PLAYER_ID }) {
  useEffect(() => {
    const timers: number[] = [];
    const local = () => sim.getPlayer(localId);
    const view = () => viewpoint?.() ?? local();
    const mine = (e: GameEvent) => !('playerId' in e) || e.playerId === localId;
    const near = (x: number, range = 22) => {
      const p = view();
      return p ? Math.abs(p.position.x - x) < range : false;
    };
    const proximity = (x: number, range: number) => {
      const p = view();
      return p ? clamp(1 - Math.abs(p.position.x - x) / range, 0, 1) : 0;
    };
    const game = useGame.getState;

    const endRun = (won: boolean) => {
      const p = local();
      if (!p) return;
      const summary = { time: sim.time, distance: distanceOf(p) };
      const flags = useStats.getState().record(summary);
      timers.push(
        window.setTimeout(() => {
          game().finishRun(won ? 'victory' : 'gameover', { summary, flags });
        }, won ? 2800 : 1700),
      );
    };

    const handle = (e: GameEvent) => {
      // In a versus round, other runners' own events (jumps, steps, sections) aren't ours.
      if (versus && !mine(e) && e.type !== 'eliminated' && e.type !== 'stomp') return;
      switch (e.type) {
        case 'jump':
          audio.play('jump');
          fx.emit('dust', e.x, e.y, 0, 6, { speedMul: 0.7 });
          break;
        case 'land':
          if (e.impact > 6) {
            fx.emit('dust', e.x, e.y, 0, Math.min(16, Math.floor(e.impact * 0.6)));
            audio.play(e.impact > 19 ? 'bigLand' : 'land', clamp(e.impact / 18, 0.4, 1));
          }
          if (e.impact > 19) cameraShake.add(0.22);
          break;
        case 'step': {
          const p = local();
          const theme = p ? sim.level.sections[p.sectionIndex].theme : 'entrance';
          fx.emit(BIOMES[theme].step, e.x, e.y, 0, e.sprint ? 2 : 1, { speedMul: 0.5 });
          audio.play('step', e.sprint ? 1 : 0.6);
          break;
        }
        case 'bounce':
          audio.play('bounce');
          fx.emit('spore', e.x, e.y, 0, 10);
          cameraShake.add(0.08);
          break;
        case 'stomp':
          if (!mine(e) && !near(e.x, 16)) break;
          audio.play('stomp');
          fx.emit('sparkle', e.x, e.y, 0, 14);
          fx.emit('dust', e.x, e.y - 0.3, 0, 8);
          cameraShake.add(0.14);
          break;
        case 'eliminated':
          if (e.cause === 'water') fx.emit('splash', e.x, sim.level.waterY, 0, 26);
          else if (e.cause !== 'disconnect') fx.emit('thorn', e.x, e.y, 0, 14);
          fx.emit('sparkle', e.x, e.y, 0, 12);
          if (!mine(e)) {
            if (near(e.x, 26)) audio.play('eliminated', 0.6);
            break;
          }
          audio.play('eliminated');
          game().triggerFlash('hurt');
          cameraShake.add(0.55);
          audio.setDanger(0);
          if (!versus) endRun(false);
          break;
        case 'victory':
          if (versus) break;
          audio.play('victory');
          for (let i = 0; i < 4; i++) {
            timers.push(window.setTimeout(() => fx.emit('sparkle', e.x + (Math.random() - 0.5) * 4, e.y + 1 + Math.random() * 2, 0, 30, { speedMul: 1.5 }), i * 350));
          }
          audio.setDanger(0);
          endRun(true);
          break;
        case 'crumble':
          audio.play('crumble');
          fx.emit('debris', e.x, e.y, 0, 18);
          break;
        case 'platformTrigger':
          audio.play('creak');
          fx.emit('debris', e.x, e.y - 0.3, 0, 4, { speedMul: 0.4 });
          break;
        case 'shatter':
          if (near(e.x)) audio.play('shatter');
          fx.emit(e.kind === 'rock' ? 'debris' : 'leaf', e.x, e.y, 0, 20);
          cameraShake.add(0.3 * proximity(e.x, 14));
          break;
        case 'hazardWarn':
          if (near(e.x, 16)) audio.play(e.kind === 'branch' || e.kind === 'popspikes' ? 'creak' : 'rumble', e.kind === 'popspikes' ? 0.5 : 1);
          if (e.kind === 'rock' || e.kind === 'branch') cameraShake.add(0.08 * proximity(e.x, 16));
          break;
        case 'fuse':
          if (near(e.x, 16)) audio.play('alert');
          fx.emit('sparkle', e.x, e.y, 0, 8, { speedMul: 0.6 });
          break;
        case 'explosion':
          if (near(e.x, 22)) audio.play('slam');
          fx.emit('sparkle', e.x, e.y, 0, 30, { speedMul: 2 });
          fx.emit('debris', e.x, e.y, 0, 24, { speedMul: 1.4 });
          fx.emit('dust', e.x, e.y, 0, 18, { speedMul: 1.6 });
          cameraShake.add(0.6 * proximity(e.x, 14));
          break;
        case 'slam':
          if (near(e.x, 18)) audio.play('slam');
          fx.emit('dust', e.x, e.y, 0, 14, { speedMul: 1.3 });
          cameraShake.add(0.35 * proximity(e.x, 12));
          break;
        case 'dart':
          if (near(e.x, 14)) audio.play('dart');
          break;
        case 'enemyAlert':
          if (near(e.x, 14)) audio.play('alert');
          break;
        case 'puff':
          if (near(e.x, 16)) audio.play('puff');
          fx.emit('spore', e.x, e.y, 0, 24, { speedMul: 1.2 });
          break;
        case 'splash':
          if (near(e.x)) audio.play('splash');
          fx.emit('splash', e.x, e.y, 0, 16);
          break;
        case 'section': {
          const sec = sim.level.sections[e.index];
          audio.play('section');
          audio.setIntensity(Math.min(4, e.index));
          // A burst of the new biome's weather marks the border.
          const p = local();
          const look = BIOMES[sec.theme];
          if (p && look.weather) fx.emit(look.weather, p.position.x, p.position.y + 1, 0, 24, { speedMul: 2 });
          game().showBanner(sec.name, `Zone ${e.index + 1} · ${Math.round(sec.startX)} m`, look.accent);
          break;
        }
      }
    };
    const off = sim.on(handle);
    audio.setIntensity(0);
    if (!versus) game().showBanner(sim.level.sections[0].name, 'How far can you go?', BIOMES[sim.level.sections[0].theme].accent);
    return () => {
      off();
      timers.forEach((t) => window.clearTimeout(t));
      audio.setDanger(0);
    };
  }, [sim, localId, versus, viewpoint]);
}

/** Pushes HUD values to the UI store ~12 times per second. */
export function HudBridge({ sim, localId = LOCAL_PLAYER_ID }: { sim: GameSimulation; localId?: string }) {
  const acc = useRef(0);
  useFrame((_, dt) => {
    const p = sim.getPlayer(localId);
    if (!p) return;
    acc.current += dt;
    if (acc.current < 0.08) return;
    acc.current = 0;
    const gap = sim.chase.enabled && sim.chase.active ? p.position.x - sim.chase.x : null;
    if (sim.status === 'running') audio.setDanger(gap === null ? 0 : clamp(1 - (gap - 3) / 14, 0, 1));
    useGame.getState().setHud({
      time: sim.time,
      distance: distanceOf(p),
      chaseGap: gap,
      sectionIndex: p.sectionIndex,
    });
  });
  return null;
}

/**
 * Compiles shaders for newly streamed-in pieces before they scroll into view. three.js only
 * compiles a material when an object using it is first drawn, which used to cause a hitch the
 * first time a new kind of enemy or hazard appeared on screen.
 */
export function ShaderPrewarm({ sim }: { sim: GameSimulation }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const seen = useRef(-1);
  const wait = useRef(0);
  useFrame(() => {
    if (sim.worldVersion === seen.current) return;
    // Give the voxelizer a few frames to swap in block materials first.
    if (++wait.current < 20) return;
    wait.current = 0;
    seen.current = sim.worldVersion;
    void gl.compileAsync(scene, camera).catch(() => {});
  });
  return null;
}

/** The track and everything on it (shared by single-player and multiplayer). */
export function WorldViews({ sim }: { sim: GameSimulation }) {
  // The backdrop, gates and biome blending follow this run's world.
  useLayoutEffect(() => {
    activeWorld.id = sim.level.world ?? 'jungle';
  }, [sim]);
  return (
    <>
      <ShaderPrewarm sim={sim} />
      <ZoneGates world={sim.level.world ?? 'jungle'} />
      <PlatformViews sim={sim} />
      {/* Enemies, hazards and props are modelled smooth, then rebuilt from blocks. */}
      {/* Creatures get chunky blocks (strongly pixelated); hazards a little finer. */}
      <Voxelize size={0.13}>
        <EnemyViews sim={sim} />
      </Voxelize>
      <Voxelize size={0.09}>
        <HazardViews sim={sim} />
      </Voxelize>
      <Bramble sim={sim} />
    </>
  );
}

const newRunSeed = () => Math.floor(Math.random() * 1e9);

/** Dev only: `?world=moon` (etc.) plays a solo run in another world. */
function devWorld(): WorldId {
  if (!import.meta.env.DEV) return 'jungle';
  const w = new URLSearchParams(window.location.search).get('world');
  return w && w in WORLDS ? (w as WorldId) : 'jungle';
}

export function GameScene() {
  const bramble = useSettings((s) => s.bramble);
  const character = useSettings((s) => s.character);
  // Every run is a fresh endless jungle (seeded, so a seed could be shared later).
  const [seed] = useState(newRunSeed);
  const sim = useMemo(() => {
    const generator = new EndlessGenerator(seed, devWorld());
    const s = new GameSimulation(generator.level, { chase: bramble, generator });
    s.addPlayer(LOCAL_PLAYER_ID);
    return s;
    // Settings changes apply to the next run, not mid-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const level = sim.level;
  // Dev-only handle for browser tests and debugging.
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __sim?: GameSimulation }).__sim = sim;
  }, [sim]);
  useEventFeedback(sim);

  useEffect(() => {
    fx.clear();
    inputManager.reset();
    audio.setMusic('game');
  }, [sim]);

  const pose = useRef<CharacterPose>({
    x: 0, y: 0, vx: 0, vy: 0, grounded: true, anim: 'idle', animTime: 0, facing: 1, sprinting: false,
    shadowY: null,
  });
  const camTarget = useRef<CameraTarget>({ x: 0, y: 0, vx: 0, facing: 1, grounded: true, alive: true });

  const poseSource = () => {
    const p = sim.getPlayer(LOCAL_PLAYER_ID);
    return p ? toPose(sim, p, pose.current) : null;
  };
  const cameraSource = () => {
    const p = sim.getPlayer(LOCAL_PLAYER_ID);
    if (!p) return null;
    const t = camTarget.current;
    t.x = p.position.x;
    t.y = p.position.y - PLAYER.halfExtentY;
    t.vx = p.velocity.x;
    t.facing = p.facing;
    t.grounded = p.isGrounded;
    t.alive = p.isAlive;
    return t;
  };

  return (
    <>
      <SimulationRunner sim={sim} />
      <HudBridge sim={sim} />
      <WorldViews sim={sim} />
      <CharacterModel id={character} source={poseSource} />
      <CameraRig target={cameraSource} minX={level.sections[0].startX + 6} />
    </>
  );
}
