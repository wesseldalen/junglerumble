import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { damp } from '../../game/math';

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

/** World metres visible vertically, and at least this many horizontally (portrait screens). */
export const VIEW_HEIGHT = 13;
const MIN_VISIBLE_WIDTH = 20;
const CAMERA_Z = 60;

/**
 * Pure 2D framing: an orthographic camera looking straight down -z. Returns the size of one
 * screen pixel in world units, for pixel snapping.
 */
export function applyOrthoView(camera: THREE.Camera, size: { width: number; height: number }, pixelRatio: number, viewHeight = VIEW_HEIGHT) {
  const cam = camera as THREE.OrthographicCamera;
  // Zooming in (smaller viewHeight) shrinks the minimum visible width proportionally.
  const zoom = Math.min(size.height / viewHeight, size.width / (MIN_VISIBLE_WIDTH * (viewHeight / VIEW_HEIGHT)));
  if (cam.isOrthographicCamera && Math.abs(cam.zoom - zoom) > 1e-6) {
    cam.zoom = zoom;
    cam.updateProjectionMatrix();
  }
  cam.rotation.set(0, 0, 0);
  return 1 / (zoom * pixelRatio);
}

/** Moves the camera so the world slides in whole pixels (no shimmering block edges). */
export function placeCamera(camera: THREE.Camera, x: number, y: number, px: number) {
  camera.position.set(Math.round(x / px) * px, Math.round(y / px) * px, CAMERA_Z);
}

/**
 * 2D side-scrolling camera: follows horizontally with look-ahead, follows vertically like a
 * platformer (re-anchors on landing, only tracks big jumps/falls in the air).
 */
export function CameraRig({ target, minX }: { target: () => CameraTarget | null; minX: number }) {
  const { camera, size, gl } = useThree();
  const st = useRef({ x: 0, y: 2.5, look: 3, anchor: 0, init: false, time: 0 });

  useFrame((_, rawDt) => {
    const t = target();
    if (!t) return;
    const dt = Math.min(rawDt, 1 / 20);
    const s = st.current;
    s.time += dt;
    const px = applyOrthoView(camera, size, gl.getPixelRatio());

    if (!s.init) {
      s.init = true;
      s.x = t.x + 3;
      s.anchor = t.y;
      s.y = t.y + 2.4;
    }

    // Vertical anchor
    if (t.alive) {
      if (t.grounded) s.anchor = damp(s.anchor, t.y, 6, dt);
      else if (t.y < s.anchor) s.anchor = Math.max(t.y, -1);
      else if (t.y > s.anchor + 3.2) s.anchor = t.y - 3.2;
    }
    const lookTarget = t.alive ? t.facing * 3.2 + t.vx * 0.22 : 0;
    s.look = damp(s.look, lookTarget, 1.8, dt);
    s.x = damp(s.x, Math.max(minX, t.x + s.look), 5, dt);
    s.y = damp(s.y, s.anchor + 2.4, t.alive ? 3.2 : 1.5, dt);

    // Shake
    cameraShake.trauma = Math.max(0, cameraShake.trauma - dt * 1.6);
    const shake = cameraShake.trauma * cameraShake.trauma;
    const sx = shake * 0.5 * (Math.sin(s.time * 37) + Math.sin(s.time * 61) * 0.5);
    const sy = shake * 0.4 * (Math.cos(s.time * 41) + Math.sin(s.time * 73) * 0.5);
    placeCamera(camera, s.x + sx, s.y + sy, px);
  });

  return null;
}
