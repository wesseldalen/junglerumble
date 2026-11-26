import { useFrame } from '@react-three/fiber';
import { Physics, useBeforePhysicsStep, useRapier } from '@react-three/rapier';
import type RAPIER from '@dimforge/rapier3d-compat';
import { useEffect, useMemo, useRef } from 'react';
import { audio } from '../audio/AudioEngine';
import { PLAYER } from '../game/config';
import { GameSimulation, LOCAL_PLAYER_ID, distanceOf } from '../game/GameSimulation';
import { inputManager } from '../game/input/InputManager';
import type { LevelDef } from '../game/level/types';
import { clamp } from '../game/math';
import { RapierPhysics } from '../game/physics/RapierPhysics';
import { useGame } from '../game/state/gameStore';
import { useSettings } from '../game/state/settingsStore';
import { useStats } from '../game/state/statsStore';
import type { GameEvent, PlayerState } from '../game/types';
import { CameraRig, cameraShake, type CameraTarget } from './camera/CameraRig';
import { fx } from './effects/Particles';
import { Bramble } from './entities/Bramble';
import { LevelProps } from './entities/Props';
import { EnemyViews } from './entities/EnemyViews';
import { HazardViews } from './entities/HazardViews';
import { PlatformViews } from './entities/PlatformViews';
import { CharacterModel } from './characters/CharacterModel';
import type { CharacterPose } from './characters/types';

/**
 * Advances the simulation inside @react-three/rapier's step loop (which also handles WASM
 * loading and pausing).
 *
 * The game owns a dedicated Rapier world, created and freed in the same effect as everything
 * placed in it. Building bodies imperatively inside the <Physics> world is unsafe: that world
 * is freed and lazily recreated when its effects re-run (React StrictMode, Suspense), leaving
 * our bodies and character controller pointing at freed memory.
 */
function SimulationRunner({ sim }: { sim: GameSimulation }) {
  const { rapier } = useRapier();
  const world = useRef<RAPIER.World | null>(null);
  const last = useRef<number | null>(null);

  useEffect(() => {
    const R = rapier as unknown as typeof RAPIER;
    const w = new R.World({ x: 0, y: 0, z: 0 });
    world.current = w;
    sim.attachPhysics(new RapierPhysics(R, w));
    return () => {
      world.current = null;
      sim.detachPhysics();
      w.free();
    };
  }, [sim, rapier]);

  useBeforePhysicsStep(() => {
    const w = world.current;
    if (!w || !sim.physics) return;
    const now = performance.now();
    // Clamp so a hitch or tab switch can never tunnel the player through the world.
    const dt = last.current === null ? 1 / 60 : clamp((now - last.current) / 1000, 1 / 240, 1 / 30);
    last.current = now;
    sim.setInput(LOCAL_PLAYER_ID, inputManager.sample());
    sim.step(dt);
    w.timestep = dt;
    w.step();
  });

  // Reset the clock whenever stepping pauses so resuming doesn't produce one huge step.
  const phase = useGame((s) => s.phase);
  useEffect(() => {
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

function toPose(sim: GameSimulation, p: PlayerState, pose: CharacterPose): CharacterPose {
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

/** Translates simulation events into sound, particles, camera shake and UI. */
function useEventFeedback(sim: GameSimulation) {
  useEffect(() => {
    const timers: number[] = [];
    const local = () => sim.getPlayer(LOCAL_PLAYER_ID);
    const near = (x: number, range = 22) => {
      const p = local();
      return p ? Math.abs(p.position.x - x) < range : false;
    };
    const proximity = (x: number, range: number) => {
      const p = local();
      return p ? clamp(1 - Math.abs(p.position.x - x) / range, 0, 1) : 0;
    };
    const game = useGame.getState;

    const endRun = (won: boolean) => {
      const p = local();
      if (!p) return;
      const summary = { time: sim.time, won };
      const flags = useStats.getState().record(summary);
      timers.push(
        window.setTimeout(() => {
          game().finishRun(won ? 'victory' : 'gameover', { summary, flags });
        }, won ? 2800 : 1700),
      );
    };

    const handle = (e: GameEvent) => {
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
          fx.emit(theme === 'ruins' ? 'dust' : 'leaf', e.x, e.y, 0, e.sprint ? 2 : 1, { speedMul: 0.5 });
          audio.play('step', e.sprint ? 1 : 0.6);
          break;
        }
        case 'bounce':
          audio.play('bounce');
          fx.emit('spore', e.x, e.y, 0, 10);
          cameraShake.add(0.08);
          break;
        case 'stomp':
          audio.play('stomp');
          fx.emit('sparkle', e.x, e.y, 0, 14);
          fx.emit('dust', e.x, e.y - 0.3, 0, 8);
          cameraShake.add(0.14);
          break;
        case 'eliminated':
          audio.play('eliminated');
          if (e.cause === 'water') fx.emit('splash', e.x, sim.level.waterY, 0, 26);
          else fx.emit('thorn', e.x, e.y, 0, 14);
          fx.emit('sparkle', e.x, e.y, 0, 12);
          game().triggerFlash('hurt');
          cameraShake.add(0.55);
          audio.setDanger(0);
          endRun(false);
          break;
        case 'victory':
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
          if (near(e.x, 16)) audio.play(e.kind === 'branch' ? 'creak' : 'rumble');
          if (e.kind === 'rock' || e.kind === 'branch') cameraShake.add(0.08);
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
          audio.setIntensity(e.index);
          game().showBanner(sec.name, `Section ${e.index + 1} of ${sim.level.sections.length}`);
          break;
        }
      }
    };
    const off = sim.on(handle);
    audio.setIntensity(0);
    game().showBanner(sim.level.sections[0].name, 'Run right · Survive the jungle');
    return () => {
      off();
      timers.forEach((t) => window.clearTimeout(t));
      audio.setDanger(0);
    };
  }, [sim]);
}

/** Pushes HUD values to the UI store ~12 times per second. */
function HudBridge({ sim }: { sim: GameSimulation }) {
  const acc = useRef(0);
  useFrame((_, dt) => {
    const p = sim.getPlayer(LOCAL_PLAYER_ID);
    if (!p) return;
    acc.current += dt;
    if (acc.current < 0.08) return;
    acc.current = 0;
    const gap = sim.chase.enabled && sim.chase.active ? p.position.x - sim.chase.x : null;
    if (sim.status === 'running') audio.setDanger(gap === null ? 0 : clamp(1 - (gap - 3) / 14, 0, 1));
    const level = sim.level;
    useGame.getState().setHud({
      time: sim.time,
      distance: distanceOf(p),
      progress: clamp((p.position.x - level.start.x) / (level.goal.x - level.start.x), 0, 1),
      chaseProgress: sim.chase.enabled ? clamp((sim.chase.x - level.start.x) / (level.goal.x - level.start.x), 0, 1) : null,
      chaseGap: gap,
      sectionIndex: p.sectionIndex,
    });
  });
  return null;
}

export function GameScene({ level }: { level: LevelDef }) {
  const bramble = useSettings((s) => s.bramble);
  const character = useSettings((s) => s.character);
  const sim = useMemo(() => {
    const s = new GameSimulation(level, { chase: bramble });
    s.addPlayer(LOCAL_PLAYER_ID);
    return s;
    // Settings changes apply to the next run, not mid-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level]);
  const paused = useGame((s) => s.phase === 'paused');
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
      <Physics timeStep="vary" paused={paused} gravity={[0, 0, 0]} colliders={false}>
        <SimulationRunner sim={sim} />
      </Physics>
      <HudBridge sim={sim} />
      <PlatformViews sim={sim} />
      <EnemyViews sim={sim} />
      <HazardViews sim={sim} />
      <LevelProps level={level} sim={sim} />
      <Bramble sim={sim} />
      <CharacterModel id={character} source={poseSource} />
      <CameraRig target={cameraSource} minX={level.sections[0].startX + 6} />
    </>
  );
}
