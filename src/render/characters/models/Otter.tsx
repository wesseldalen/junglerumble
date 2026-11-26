import { GlossyEye, Part, capsule, layer, paintedSphere, smooth, solid } from '../kit';
import type { ModelProps } from '../types';

const BROWN = '#6e4228';
const DEEP = '#4e2c1a';
const CREAM = '#f1e0c4';
const NOSE = '#3a2116';

// Head: brown, with a soft cream face mask over the front and brow.
const headGeo = paintedSphere((p) => layer(BROWN, [CREAM, smooth(0.3, 0.6, p.z + p.y * 0.15) * smooth(-0.6, -0.3, p.y)], [DEEP, smooth(0.6, 0.95, -p.z) * 0.4]));
const muzzleGeo = paintedSphere(solid(CREAM));
const noseGeo = paintedSphere((p) => layer(NOSE, ['#6a4030', smooth(0.5, 0.9, p.y) * 0.5]));
const earGeo = paintedSphere((p) => layer(BROWN, [DEEP, smooth(0.2, 0.7, p.z)]));
// Body: pear-shaped, cream belly fading into brown sides and back.
const bodyGeo = paintedSphere((p) => layer(BROWN, [CREAM, smooth(0.45, 0.72, p.z) * (1 - smooth(0.35, 0.7, p.y))], [DEEP, smooth(0.5, 1, -p.z) * 0.3]), { pear: 0.22 });
const armGeo = capsule(0.075, 0.26, (p) => layer(BROWN, [DEEP, smooth(-0.6, -1, p.y)]));
const legGeo = capsule(0.08, 0.16, solid(BROWN));
const footGeo = paintedSphere(solid(DEEP));
const tailGeo = paintedSphere((p) => layer(BROWN, [DEEP, smooth(0, 1, -p.z)]));

/**
 * Pebble the otter: big rounded head with a cream face mask, glossy dark eyes, large rounded
 * nose, chocolate-brown body with a soft cream belly, short chunky limbs and a thick tail.
 */
export function Otter({ rig, castShadow }: ModelProps) {
  return (
    <group>
      {[1, -1].map((s, i) => (
        <group key={s} ref={(o) => void (rig.legs[i] = o)} position={[s * 0.13, 0.27, 0]}>
          <Part geo={legGeo} scale={1} castShadow={castShadow} />
          <Part geo={footGeo} at={[0, -0.17, 0.05]} scale={[0.1, 0.06, 0.14]} castShadow={castShadow} />
        </group>
      ))}
      <group ref={(o) => void (rig.body = o)} position={[0, 0.56, 0]}>
        <Part geo={bodyGeo} scale={[0.3, 0.33, 0.27]} castShadow={castShadow} />
        {[1, -1].map((s, i) => (
          <group key={s} ref={(o) => void (rig.arms[i] = o)} position={[s * 0.26, 0.14, 0.04]} rotation={[0, 0, s * 0.12]}>
            <Part geo={armGeo} scale={1} castShadow={castShadow} />
          </group>
        ))}
        {/* Thick tapering tail */}
        <group position={[0, -0.22, -0.2]} rotation={[0.9, 0, 0]}>
          <group ref={(o) => void (rig.tail[0] = o)}>
            <Part geo={tailGeo} at={[0, 0, -0.14]} scale={[0.1, 0.07, 0.2]} castShadow={castShadow} />
            <group position={[0, 0, -0.3]}>
              <group ref={(o) => void (rig.tail[1] = o)}>
                <Part geo={tailGeo} at={[0, 0, -0.1]} scale={[0.07, 0.05, 0.15]} castShadow={castShadow} />
              </group>
            </group>
          </group>
        </group>
        {/* Big rounded head */}
        <group ref={(o) => void (rig.head = o)} position={[0, 0.45, 0.03]}>
          <Part geo={headGeo} scale={[0.3, 0.27, 0.27]} castShadow={castShadow} />
          <Part geo={muzzleGeo} at={[0, -0.08, 0.2]} scale={[0.13, 0.09, 0.09]} castShadow={castShadow} />
          <Part geo={noseGeo} at={[0, -0.03, 0.29]} scale={[0.075, 0.055, 0.05]} gloss castShadow={castShadow} />
          {[1, -1].map((s, i) => (
            <group key={s} ref={(o) => void (rig.ears[i] = o)} position={[s * 0.24, 0.16, -0.04]}>
              <Part geo={earGeo} scale={[0.065, 0.06, 0.04]} rotation={[0, s * 0.5, 0]} castShadow={castShadow} />
            </group>
          ))}
          <GlossyEye rig={rig} index={0} position={[0.115, 0.05, 0.235]} size={0.05} rotation={[0, 0.35, 0]} />
          <GlossyEye rig={rig} index={1} position={[-0.115, 0.05, 0.235]} size={0.05} rotation={[0, -0.35, 0]} />
        </group>
      </group>
    </group>
  );
}

