import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { CharacterId } from '../../game/characters';
import { clamp, damp } from '../../game/math';
import type { AnimationState } from '../../game/types';
import { getShadowTexture } from '../textures';
import { duckVoxels, parrotVoxels, penguinVoxels } from './voxel/birds';
import { catVoxels } from './voxel/cat';
import { chameleonVoxels } from './voxel/chameleon';
import { chickenVoxels } from './voxel/chicken';
import { crocVoxels } from './voxel/croc';
import { dogVoxels } from './voxel/dog';
import { foxVoxels } from './voxel/fox';
import { VoxelCharacter, type CharacterVoxels } from './voxel/kit';
import { otterVoxels } from './voxel/otter';
import { ratVoxels } from './voxel/rat';
import { createRig, type CharacterPose, type ModelProps, type Rig } from './types';

interface Style {
  Model: (p: ModelProps) => React.ReactNode;
  /** Arms are wings: they flap instead of swinging. */
  wings?: boolean;
  /** Resting tail lift per segment (radians, + = up) and sway amount. */
  tailLift: number;
  tailSway: number;
  /** Rotation of the first tail segment (feather fans wiggle, long tails whip). */
  tailBase?: number;
  legSwing: number;
}

const MODEL_SCALE = 1.12;

const voxel = (def: () => CharacterVoxels) => (p: ModelProps) => <VoxelCharacter {...p} def={def()} />;

const STYLES: Record<CharacterId, Style> = {
  rat: { Model: voxel(ratVoxels), tailLift: 0.22, tailSway: 0.35, tailBase: -0.35, legSwing: 0.95 },
  croc: { Model: voxel(crocVoxels), tailLift: 0.1, tailSway: 0.22, tailBase: -0.3, legSwing: 0.75 },
  otter: { Model: voxel(otterVoxels), tailLift: 0.08, tailSway: 0.3, tailBase: -0.25, legSwing: 0.9 },
  dog: { Model: voxel(dogVoxels), tailLift: 0.55, tailSway: 0.9, tailBase: 0.6, legSwing: 0.9 },
  cat: { Model: voxel(catVoxels), tailLift: 0.35, tailSway: 0.4, tailBase: 0.7, legSwing: 0.95 },
  parrot: { Model: voxel(parrotVoxels), wings: true, tailLift: 0.06, tailSway: 0.12, tailBase: -0.75, legSwing: 0.8 },
  duck: { Model: voxel(duckVoxels), wings: true, tailLift: 0, tailSway: 0.5, tailBase: 0.5, legSwing: 0.85 },
  penguin: { Model: voxel(penguinVoxels), wings: true, tailLift: 0, tailSway: 0.3, tailBase: -0.2, legSwing: 0.6 },
  chicken: { Model: voxel(chickenVoxels), wings: true, tailLift: 0.1, tailSway: 0.4, tailBase: 0.3, legSwing: 0.85 },
  chameleon: { Model: voxel(chameleonVoxels), tailLift: -0.35, tailSway: 0.2, tailBase: 0.1, legSwing: 0.7 },
  fox: { Model: voxel(foxVoxels), tailLift: 0.12, tailSway: 0.45, tailBase: -0.15, legSwing: 0.95 },
};

const SIDE = [1, -1] as const;

/**
 * Renders a playable character and animates its rig from a CharacterPose:
 * idle breathing, run cycle, jump/fall poses, landing squash, victory hops and the knock-out tumble.
 */
export function CharacterModel({ id, source, castShadow = true }: { id: CharacterId; source: () => CharacterPose | null; castShadow?: boolean }) {
  const style = STYLES[id];
  const rig = useMemo<Rig>(createRig, [id]);
  const rest = useRef(new Map<THREE.Object3D, THREE.Vector3>());
  const root = useRef<THREE.Group>(null!);
  const facing = useRef<THREE.Group>(null!);
  const squash = useRef<THREE.Group>(null!);
  const shadow = useRef<THREE.Mesh>(null!);
  const shadowMat = useMemo(() => new THREE.MeshBasicMaterial({ map: getShadowTexture(), transparent: true, depthWrite: false }), []);

  const st = useRef({
    runPhase: 0,
    legSwing: 0,
    tuck: 0,
    armSwing: 0,
    armRaise: 0.1,
    flap: 0,
    lean: 0,
    bob: 0,
    sy: 1,
    syVel: 0,
    rotY: 0.6,
    blinkTimer: 2,
    blink: 0,
    lookY: 0,
    lookTimer: 1,
    earTwitch: 0,
    prevGrounded: true,
    prevAnim: 'idle' as AnimationState,
    time: 0,
  });

  useFrame((_, rawDt) => {
    const pose = source();
    if (!pose) return;
    const dt = Math.min(rawDt, 1 / 20);
    const s = st.current;
    s.time += dt;
    const t = s.time;
    const anim = pose.anim;
    const speed = Math.abs(pose.vx);
    const restOf = (o: THREE.Object3D) => {
      let r = rest.current.get(o);
      if (!r) {
        r = o.position.clone();
        rest.current.set(o, r);
      }
      return r;
    };

    // ── Squash & stretch spring
    if (pose.grounded && !s.prevGrounded) s.syVel -= clamp(Math.abs(s.sy - 1) * 4 + 3.5, 2, 7);
    if (anim === 'jump' && s.prevAnim !== 'jump') s.syVel += 5;
    let syTarget = 1;
    if (!pose.grounded && anim !== 'eliminated') syTarget = 1 + clamp(pose.vy * 0.012, -0.1, 0.14);
    s.syVel += (-(s.sy - syTarget) * 220 - s.syVel * 16) * dt;
    s.sy = clamp(s.sy + s.syVel * dt, 0.65, 1.35);
    s.prevGrounded = pose.grounded;
    s.prevAnim = anim;

    // ── Pose targets
    let legAmp = 0;
    let armRaise = 0.1 + Math.sin(t * 2.4) * 0.03;
    let armAmp = 0;
    let flapTarget = 0;
    let lean = 0;
    let tuck = 0;
    let bob = Math.sin(t * 2.6) * 0.015;
    let rotYTarget = pose.front ? pose.facing * 0.2 : pose.facing * 0.6;
    let spin = 0;
    let yOffset = 0;
    let rollZ = 0;
    let tailEnergy = 0.4;

    switch (anim) {
      case 'idle':
        break;
      case 'land':
        armRaise = 0.5;
        tuck = 0.35;
        bob = -0.05;
        break;
      case 'run': {
        const k = clamp(speed / 7.5, 0, 1.5);
        s.runPhase += dt * (7 + speed * 1.6);
        legAmp = style.legSwing * k + (pose.sprinting ? 0.2 : 0);
        armAmp = 0.8 * k;
        armRaise = 0.25 + (pose.sprinting ? 0.2 : 0);
        flapTarget = style.wings ? 0.25 : 0;
        lean = 0.14 * k + (pose.sprinting ? 0.08 : 0);
        bob = Math.abs(Math.sin(s.runPhase)) * 0.07 * k;
        rotYTarget = pose.facing * 1.05;
        tailEnergy = 1;
        break;
      }
      case 'jump':
        armRaise = style.wings ? 1.1 : 2.2;
        flapTarget = style.wings ? 1 : 0;
        tuck = 0.65;
        lean = 0.08;
        rotYTarget = pose.facing * 0.95;
        tailEnergy = 0.8;
        break;
      case 'fall':
        armRaise = style.wings ? 1.2 : 2.0 + Math.sin(t * 22) * 0.25;
        flapTarget = style.wings ? 1 : 0;
        tuck = -0.15;
        legAmp = 0.3;
        s.runPhase += dt * 14;
        rotYTarget = pose.facing * 0.85;
        tailEnergy = 1;
        break;
      case 'victory': {
        const hop = Math.abs(Math.sin(pose.animTime * 5));
        yOffset = hop * 0.5;
        armRaise = style.wings ? 1.3 : 2.6 + Math.sin(t * 12) * 0.25;
        flapTarget = style.wings ? 1 : 0;
        spin = pose.front ? 0 : pose.animTime * 4;
        tuck = hop > 0.5 ? 0.4 : 0;
        tailEnergy = 1.4;
        break;
      }
      case 'eliminated': {
        const et = pose.animTime;
        if (et > 0.25) {
          const tt = et - 0.25;
          yOffset = 9 * tt - 0.5 * 28 * tt * tt;
          rollZ = tt * 9 * -pose.facing;
        }
        armRaise = style.wings ? 1.4 : 2.6;
        flapTarget = style.wings ? 1 : 0;
        tuck = -0.3;
        rotYTarget = 0;
        break;
      }
    }

    s.legSwing = damp(s.legSwing, legAmp, 14, dt);
    s.armSwing = damp(s.armSwing, armAmp, 14, dt);
    s.armRaise = damp(s.armRaise, armRaise, 14, dt);
    s.flap = damp(s.flap, flapTarget, 10, dt);
    s.lean = damp(s.lean, lean, 10, dt);
    s.bob = damp(s.bob, bob, 20, dt);
    s.tuck = damp(s.tuck, tuck, 14, dt);
    s.rotY = damp(s.rotY, rotYTarget, 12, dt);

    // ── Root
    root.current.position.set(pose.x, pose.y + yOffset, 0);
    facing.current.rotation.set(0, s.rotY + spin, rollZ);
    squash.current.scale.set(1 / Math.sqrt(s.sy), s.sy, 1 / Math.sqrt(s.sy));

    const swing = Math.sin(s.runPhase);
    if (rig.body) {
      rig.body.position.y = restOf(rig.body).y + s.bob;
      rig.body.rotation.x = s.lean;
    }
    if (rig.head) {
      s.lookTimer -= dt;
      if (s.lookTimer <= 0) {
        s.lookTimer = 1 + Math.random() * 2.5;
        s.lookY = anim === 'idle' ? (Math.random() * 2 - 1) * 0.35 : 0;
      }
      rig.head.rotation.x = -s.lean * 0.7 + clamp(-pose.vy * 0.012, -0.2, 0.2) + Math.sin(t * 2.6) * 0.02;
      rig.head.rotation.y = damp(rig.head.rotation.y, s.lookY, 5, dt);
    }

    // Legs (negative x = forward); tuck pulls both forward for jumps.
    SIDE.forEach((side, i) => {
      const leg = rig.legs[i];
      if (leg) leg.rotation.x = -side * swing * s.legSwing - s.tuck;
    });

    // Arms swing opposite to the legs; wings flap instead.
    SIDE.forEach((side, i) => {
      const arm = rig.arms[i];
      if (!arm) return;
      if (style.wings) {
        const flap = Math.sin(t * 30) * 0.6 * s.flap;
        arm.rotation.set(side * swing * s.armSwing * 0.3, 0, side * (s.armRaise * 0.6 + flap + s.flap * 0.4));
      } else {
        arm.rotation.set(side * swing * s.armSwing, 0, side * s.armRaise);
      }
    });

    // Tail: rests lifted, sways and whips more with energy.
    const n = rig.tail.length;
    rig.tail.forEach((seg, i) => {
      if (!seg) return;
      const k = (i + 1) / Math.max(1, n);
      seg.rotation.y = Math.sin(t * (2.2 + tailEnergy * 3) - i * 0.7) * style.tailSway * tailEnergy * (0.5 + k);
      seg.rotation.x = (i === 0 ? (style.tailBase ?? 0) : style.tailLift) + Math.sin(t * 3 - i * 0.6) * 0.04 + (anim === 'run' ? 0.08 : 0);
    });

    // Ears twitch now and then.
    s.earTwitch = Math.max(0, s.earTwitch - dt * 4);
    if (Math.random() < dt * 0.4) s.earTwitch = 1;
    rig.ears.forEach((ear, i) => {
      if (!ear) return;
      const r = restOf(ear);
      ear.position.y = r.y;
      ear.rotation.x = (i === 0 ? 1 : 0.6) * Math.sin(s.earTwitch * Math.PI) * 0.25 - clamp(pose.vy * 0.015, -0.3, 0.3);
    });

    // Blink (and eyes shut when knocked out).
    s.blinkTimer -= dt;
    if (s.blinkTimer <= 0) {
      s.blink = 0.13;
      s.blinkTimer = 1.8 + Math.random() * 3.2;
    }
    s.blink = Math.max(0, s.blink - dt);
    const open = anim === 'eliminated' ? 0.12 : s.blink > 0 ? 0.12 : 1;
    rig.eyes.forEach((e) => e && (e.scale.y = damp(e.scale.y, open, 40, dt)));

    // Blob shadow on the ground below
    const sh = shadow.current;
    if (pose.shadowY !== null && anim !== 'eliminated') {
      sh.visible = true;
      const h = Math.max(0, pose.y - pose.shadowY);
      sh.position.set(0, pose.shadowY - pose.y - yOffset + 0.03, 0);
      const k = clamp(1 - h / 7, 0.25, 1);
      sh.scale.set(1.2 * k, 1.2 * k, 1);
      shadowMat.opacity = k;
    } else {
      sh.visible = false;
    }
  });

  const Model = style.Model;
  return (
    <group ref={root}>
      <mesh ref={shadow} rotation-x={-Math.PI / 2} material={shadowMat} renderOrder={-1}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <group ref={facing}>
        <group ref={squash}>
          {/* Drawn a touch larger than the collider so the runner reads clearly from the side camera. */}
          <group scale={MODEL_SCALE}>
            <Model key={id} rig={rig} castShadow={castShadow} />
          </group>
        </group>
      </group>
    </group>
  );
}
