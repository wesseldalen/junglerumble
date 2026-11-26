import { GlossyEye, Part, capsule, layer, paintedSphere, smooth, solid } from '../kit';
import type { ModelProps } from '../types';

const TAN = '#c9854a';
const WHITE = '#fbf6ec';
const SADDLE = '#3b2a22';
const EAR = '#6e4228';
const NOSE = '#1a1210';

// Beagle pattern: tan head with a white blaze down the middle.
const headGeo = paintedSphere((p) => layer(TAN, [WHITE, smooth(0.16, 0.06, Math.abs(p.x)) * smooth(0.45, 0.75, p.z)], [WHITE, smooth(-0.3, -0.7, p.y) * smooth(0.2, 0.6, p.z)]));
const muzzleGeo = paintedSphere((p) => layer(WHITE, ['#efe6d6', smooth(0, -0.8, p.y) * 0.6]));
const noseGeo = paintedSphere((p) => layer(NOSE, ['#4a3a34', smooth(0.5, 0.9, p.y) * 0.6]));
// Body: white chest and belly, tan sides, dark saddle over the back.
const bodyGeo = paintedSphere((p) => layer(TAN, [WHITE, smooth(0.5, 0.8, p.z) * (1 - smooth(0.3, 0.7, p.y))], [WHITE, smooth(-0.6, -0.9, p.y)], [SADDLE, smooth(0.0, 0.45, -p.z) * smooth(-0.45, -0.1, p.y)]), { pear: 0.18 });
const earGeo = paintedSphere((p) => layer(EAR, ['#5a3420', smooth(0.2, 1, -p.y) * 0.5]));
const armGeo = capsule(0.07, 0.25, (p) => layer(TAN, [WHITE, smooth(-0.45, -0.75, p.y)]));
const legGeo = capsule(0.075, 0.16, (p) => layer(TAN, [WHITE, smooth(-0.2, -0.6, p.y)]));
const pawGeo = paintedSphere(solid(WHITE));
const tailGeo = paintedSphere((p) => layer(TAN, [WHITE, smooth(-0.3, -0.8, p.z)]));

/** Biscuit the dog: beagle colouring with a white blaze, long floppy ears and a waggy white-tipped tail. */
export function Dog({ rig, castShadow }: ModelProps) {
  return (
    <group>
      {[1, -1].map((s, i) => (
        <group key={s} ref={(o) => void (rig.legs[i] = o)} position={[s * 0.13, 0.27, 0]}>
          <Part geo={legGeo} scale={1} castShadow={castShadow} />
          <Part geo={pawGeo} at={[0, -0.17, 0.05]} scale={[0.09, 0.055, 0.13]} castShadow={castShadow} />
        </group>
      ))}
      <group ref={(o) => void (rig.body = o)} position={[0, 0.56, 0]}>
        <Part geo={bodyGeo} scale={[0.29, 0.32, 0.27]} castShadow={castShadow} />
        {[1, -1].map((s, i) => (
          <group key={s} ref={(o) => void (rig.arms[i] = o)} position={[s * 0.25, 0.14, 0.04]} rotation={[0, 0, s * 0.12]}>
            <Part geo={armGeo} scale={1} castShadow={castShadow} />
          </group>
        ))}
        <group position={[0, 0.02, -0.25]} rotation={[-0.7, 0, 0]}>
          <group ref={(o) => void (rig.tail[0] = o)}>
            <Part geo={tailGeo} at={[0, 0, -0.12]} scale={[0.05, 0.05, 0.16]} castShadow={castShadow} />
          </group>
        </group>
        <group ref={(o) => void (rig.head = o)} position={[0, 0.44, 0.04]}>
          <Part geo={headGeo} scale={[0.27, 0.25, 0.25]} castShadow={castShadow} />
          <Part geo={muzzleGeo} at={[0, -0.08, 0.19]} scale={[0.14, 0.1, 0.11]} castShadow={castShadow} />
          <Part geo={noseGeo} at={[0, -0.03, 0.29]} scale={[0.07, 0.05, 0.05]} gloss castShadow={castShadow} />
          {/* Long floppy ears */}
          {[1, -1].map((s, i) => (
            <group key={s} ref={(o) => void (rig.ears[i] = o)} position={[s * 0.23, 0.1, -0.02]} rotation={[0, 0, s * 0.18]}>
              <Part geo={earGeo} at={[s * 0.02, -0.14, 0]} scale={[0.065, 0.18, 0.11]} castShadow={castShadow} />
            </group>
          ))}
          <GlossyEye rig={rig} index={0} position={[0.1, 0.06, 0.21]} size={0.045} rotation={[0, 0.35, 0]} />
          <GlossyEye rig={rig} index={1} position={[-0.1, 0.06, 0.21]} size={0.045} rotation={[0, -0.35, 0]} />
        </group>
      </group>
    </group>
  );
}
