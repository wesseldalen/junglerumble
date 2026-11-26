import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { clamp, damp } from '../../game/math';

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
  y: number;
  vx: number;
  facing: number;
  grounded: boolean;
  alive: boolean;
}

const MIN_VISIBLE_WIDTH = 20;
// Narrow lens from far away: almost no perspective, so the world reads as a 2D side-scroller.
const BASE_DISTANCE = 34;
const FOV = 20;

/**
 * 2.5D side-scrolling camera: follows horizontally with look-ahead, follows vertically like a
 * platformer (re-anchors on landing, only tracks big jumps/falls in the air), and widens on
 * portrait screens so upcoming obstacles remain visible.
 */
export function CameraRig({ target, minX }: { target: () => CameraTarget | null; minX: number }) {
  const { camera, size } = useThree();
  const st = useRef({ x: 0, y: 2.5, look: 3, anchor: 0, init: false, time: 0 });
  const lookAt = useRef(new THREE.Vector3());

  useFrame((_, rawDt) => {
    const t = target();
    if (!t) return;
    const dt = Math.min(rawDt, 1 / 20);
    const s = st.current;
    s.time += dt;
    const cam = camera as THREE.PerspectiveCamera;

    // Distance so at least MIN_VISIBLE_WIDTH metres of the level are visible horizontally.
    const aspect = size.width / size.height;
    const halfV = THREE.MathUtils.degToRad(FOV / 2);
    const needed = MIN_VISIBLE_WIDTH / 2 / (Math.tan(halfV) * aspect);
    const dist = clamp(Math.max(BASE_DISTANCE, needed), BASE_DISTANCE, 80);
    if (cam.fov !== FOV) {
      cam.fov = FOV;
      cam.updateProjectionMatrix();
    }

    if (!s.init) {
      s.init = true;
      s.x = t.x + 3;
      s.anchor = t.y;
      s.y = t.y + 2.1;
    }

    // Vertical anchor
    if (t.alive) {
      if (t.grounded) s.anchor = damp(s.anchor, t.y, 6, dt);
      else if (t.y < s.anchor) s.anchor = t.y;
      else if (t.y > s.anchor + 3.2) s.anchor = t.y - 3.2;
    }
    const lookTarget = t.alive ? t.facing * 3.2 + t.vx * 0.22 : 0;
    s.look = damp(s.look, lookTarget, 1.8, dt);
    s.x = damp(s.x, Math.max(minX, t.x + s.look), 5, dt);
    s.y = damp(s.y, s.anchor + 2.1, t.alive ? 3.2 : 1.5, dt);

    // Shake
    cameraShake.trauma = Math.max(0, cameraShake.trauma - dt * 1.6);
    const shake = cameraShake.trauma * cameraShake.trauma;
    const sx = shake * 0.6 * (Math.sin(s.time * 37) + Math.sin(s.time * 61) * 0.5);
    const sy = shake * 0.5 * (Math.cos(s.time * 41) + Math.sin(s.time * 73) * 0.5);

    // Level side view (a hair above the path) for a flat, 2D platformer look.
    cam.position.set(s.x + sx, s.y + 1.2 + sy, dist);
    lookAt.current.set(s.x + sx * 0.5, s.y + 0.9 + sy * 0.5, 0);
    cam.lookAt(lookAt.current);
  });

  return null;
}
