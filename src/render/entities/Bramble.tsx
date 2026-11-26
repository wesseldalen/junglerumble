import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { GameSimulation } from '../../game/GameSimulation';
import { createRng } from '../../game/math';
import { GeoBatch, prims } from '../geometry';
import { createSwayMaterial, mats } from '../materials';

/**
 * The Creeping Bramble: a wall of writhing thorn tentacles and dark mist that chases the player.
 * Its leading edge sits exactly at `sim.chase.x`.
 */
export function Bramble({ sim }: { sim: GameSimulation }) {
  const g = useRef<THREE.Group>(null!);
  const eyes = useRef<THREE.Group>(null!);
  const { geo, mat } = useMemo(() => {
    const rng = createRng(77);
    const b = new GeoBatch();
    for (let i = 0; i < 46; i++) {
      // Each tentacle is a curved tube reaching to the right
      const y0 = rng.range(-6, 28);
      const z0 = rng.range(-5, 3);
      const reach = rng.range(0.8, 3);
      const pts = [
        new THREE.Vector3(-6, y0, z0),
        new THREE.Vector3(-3, y0 + rng.range(-2, 2), z0 + rng.range(-1, 1)),
        new THREE.Vector3(-0.8, y0 + rng.range(-2, 2), z0),
        new THREE.Vector3(reach - 1, y0 + rng.range(-1.5, 1.5), z0 + rng.range(-0.5, 0.5)),
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      const r = rng.range(0.15, 0.4);
      b.add(new THREE.TubeGeometry(curve, 12, r, 6), new THREE.Matrix4(), rng.pick(['#2b1238', '#3a1a4a', '#1f0e2a', '#4a1f52']), 1, 0.15);
      for (let k = 0; k < 6; k++) {
        const p = curve.getPoint(rng.range(0.3, 1));
        const m = new THREE.Matrix4().compose(
          p,
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.range(0, 6), rng.range(0, 6), rng.range(0, 6))),
          new THREE.Vector3(0.07, 0.4, 0.07),
        );
        b.add(prims.cone, m, '#c9a0d8', 1);
      }
    }
    // Dark trunk mass behind the tendrils
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(rng.range(-14, -5), rng.range(-6, 26), rng.range(-6, 3)), new THREE.Quaternion(), new THREE.Vector3(rng.range(2, 4), rng.range(2, 4), rng.range(2, 3)));
      b.add(prims.blob, m, '#160a1e', 0.3);
    }
    const material = createSwayMaterial({ flat: true });
    material.emissive = new THREE.Color('#3a0a40');
    material.emissiveIntensity = 0.4;
    return { geo: b.build()!, mat: material };
  }, []);
  const fogMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#12051a', transparent: true, opacity: 0.85, depthWrite: false }),
    [],
  );

  useFrame(({ clock }) => {
    const c = sim.chase;
    g.current.visible = c.enabled;
    if (!c.enabled) return;
    const t = clock.elapsedTime;
    g.current.position.x = c.x + Math.sin(t * 2) * 0.15;
    eyes.current.children.forEach((e, i) => {
      const blink = Math.sin(t * 0.7 + i * 1.9) > 0.97 ? 0.1 : 1;
      e.scale.set(0.3, 0.16 * blink, 0.1);
    });
  });

  return (
    <group ref={g}>
      <mesh geometry={geo} material={mat} />
      <mesh material={fogMat} position={[-11, 10, 0]}>
        <boxGeometry args={[12, 44, 16]} />
      </mesh>
      <group ref={eyes}>
        {[
          [-2.6, 3, 1.5],
          [-2.0, 3.1, 1.5],
          [-3.5, 9, 1],
          [-2.9, 9.1, 1],
          [-3, 15, 1.2],
          [-2.4, 15.1, 1.2],
        ].map((p, i) => (
          <mesh key={i} material={mats.glow('#ff2a4a', 3)} position={p as [number, number, number]} geometry={prims.smoothSphere} />
        ))}
      </group>
    </group>
  );
}
