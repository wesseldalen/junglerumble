import { useMemo } from 'react';
import * as THREE from 'three';
import { GlossyEye, Part, capsule, glossMaterial, layer, paintedSphere, scaleMaterial, smooth } from '../kit';
import type { ModelProps } from '../types';

const GREEN = '#58a83a';
const DARK = '#3d8228';
const BELLY = '#e3e8a6';

const spots = (p: THREE.Vector3) => Math.max(0, Math.sin(p.x * 11) * Math.sin(p.z * 9 + 1) * Math.sin(p.y * 7));
// Green hide with darker speckles on top and a pale throat/belly underneath.
const headGeo = paintedSphere((p) => layer(GREEN, [BELLY, smooth(-0.15, -0.55, p.y)], [DARK, spots(p) * smooth(0, 0.6, p.y)]));
const snoutGeo = paintedSphere((p) => layer(GREEN, [BELLY, smooth(-0.1, -0.5, p.y)], [DARK, spots(p) * 0.6 * smooth(0, 0.6, p.y)]));
const bodyGeo = paintedSphere(
  (p) => layer(GREEN, [BELLY, smooth(0.35, 0.65, p.z) * (1 - smooth(0.5, 0.85, p.y))], ['#cdd48c', smooth(0.35, 0.65, p.z) * (Math.sin(p.y * 22) > 0.7 ? 0.6 : 0)], [DARK, smooth(0.3, 1, -p.z) * 0.6]),
  { pear: 0.2 },
);
const bumpGeo = paintedSphere((p) => layer(GREEN, [DARK, smooth(-0.2, 0.6, p.y) * 0.6]));
const armGeo = capsule(0.075, 0.24, (p) => layer(GREEN, [BELLY, smooth(0.3, 0.9, p.z) * 0.4]));
const legGeo = capsule(0.085, 0.16, (p) => layer(GREEN, [BELLY, smooth(0.3, 0.9, p.z) * 0.4]));
const tailGeo = paintedSphere((p) => layer(GREEN, [BELLY, smooth(-0.3, -0.8, p.y)], [DARK, smooth(0.4, 1, p.y)]));

/** Snapper the crocodile: long rounded snout with a toothy grin, eyes on bumps, ridged back and tail. */
export function Croc({ rig, castShadow }: ModelProps) {
  const teeth = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#fffdf2', roughness: 0.3, clearcoat: 0.5 }), []);
  const mouth = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7a2a2a', roughness: 0.6 }), []);
  return (
    <group>
      {[1, -1].map((s, i) => (
        <group key={s} ref={(o) => void (rig.legs[i] = o)} position={[s * 0.15, 0.27, 0]}>
          <Part material={scaleMaterial} geo={legGeo} scale={1} castShadow={castShadow} />
          <Part material={scaleMaterial} geo={bumpGeo} at={[0, -0.17, 0.06]} scale={[0.1, 0.055, 0.15]} castShadow={castShadow} />
        </group>
      ))}
      <group ref={(o) => void (rig.body = o)} position={[0, 0.57, 0]}>
        <Part material={scaleMaterial} geo={bodyGeo} scale={[0.31, 0.34, 0.28]} castShadow={castShadow} />
        {/* Ridge of scutes down the back */}
        {[0.2, 0.08, -0.04, -0.16].map((y) => (
          <Part key={y} geo={bumpGeo} at={[0, y, -0.27 + Math.abs(y) * 0.1]} scale={[0.06, 0.045, 0.05]} castShadow={castShadow} />
        ))}
        {[1, -1].map((s, i) => (
          <group key={s} ref={(o) => void (rig.arms[i] = o)} position={[s * 0.27, 0.14, 0.04]} rotation={[0, 0, s * 0.12]}>
            <Part material={scaleMaterial} geo={armGeo} scale={1} castShadow={castShadow} />
          </group>
        ))}
        <group position={[0, -0.24, -0.2]} rotation={[0.5, 0, 0]}>
          <group ref={(o) => void (rig.tail[0] = o)}>
            <Part material={scaleMaterial} geo={tailGeo} at={[0, 0, -0.16]} scale={[0.13, 0.1, 0.24]} castShadow={castShadow} />
            <group position={[0, 0, -0.36]}>
              <group ref={(o) => void (rig.tail[1] = o)}>
                <Part material={scaleMaterial} geo={tailGeo} at={[0, 0, -0.13]} scale={[0.08, 0.065, 0.2]} castShadow={castShadow} />
              </group>
            </group>
          </group>
        </group>
        <group ref={(o) => void (rig.head = o)} position={[0, 0.44, 0.04]}>
          <Part material={scaleMaterial} geo={headGeo} scale={[0.27, 0.22, 0.24]} castShadow={castShadow} />
          {/* Long rounded snout, open in a toothy grin */}
          <Part material={scaleMaterial} geo={snoutGeo} at={[0, -0.03, 0.3]} scale={[0.17, 0.095, 0.27]} castShadow={castShadow} />
          <mesh material={mouth} position={[0, -0.09, 0.32]} scale={[0.155, 0.016, 0.24]}>
            <sphereGeometry args={[1, 32, 16]} />
          </mesh>
          {[-1, 1].flatMap((s) =>
            [0.16, 0.25, 0.34, 0.43].map((z) => (
              <mesh key={`${s}${z}`} material={teeth} position={[s * (0.145 - (z - 0.16) * 0.3), -0.085, z]} rotation={[Math.PI, 0, 0]} scale={[0.014, 0.03, 0.014]}>
                <coneGeometry args={[1, 1, 10]} />
              </mesh>
            )),
          )}
          {/* Nostril bumps */}
          {[1, -1].map((s) => (
            <Part key={s} geo={bumpGeo} at={[s * 0.05, 0.05, 0.53]} scale={0.03} castShadow={false} />
          ))}
          {[1, -1].map((s) => (
            <mesh key={s} material={glossMaterial} position={[s * 0.05, 0.075, 0.555]} scale={0.012}>
              <sphereGeometry args={[1, 12, 8]} />
            </mesh>
          ))}
          {/* Eye bumps on top of the head */}
          {[1, -1].map((s) => (
            <Part key={s} geo={bumpGeo} at={[s * 0.1, 0.16, 0.08]} scale={[0.085, 0.075, 0.075]} castShadow={castShadow} />
          ))}
          <GlossyEye rig={rig} index={0} position={[0.11, 0.18, 0.14]} size={0.045} rotation={[-0.2, 0.3, 0]} />
          <GlossyEye rig={rig} index={1} position={[-0.11, 0.18, 0.14]} size={0.045} rotation={[-0.2, -0.3, 0]} />
        </group>
      </group>
    </group>
  );
}
