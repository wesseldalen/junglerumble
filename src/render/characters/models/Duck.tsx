import { GlossyEye, Part, capsule, layer, paintedSphere, smooth, solid } from '../kit';
import type { ModelProps } from '../types';

const WHITE = '#f9f5ec';
const SHADE = '#e6dccb';
const BILL = '#ffa62b';
const BILL_DARK = '#e88a14';

// Soft white plumage with warm shading underneath.
const headGeo = paintedSphere((p) => layer(WHITE, [SHADE, smooth(-0.2, -0.9, p.y) * 0.7]));
const bodyGeo = paintedSphere((p) => layer(WHITE, [SHADE, smooth(-0.1, -0.9, p.y) * 0.8]), { pear: 0.3 });
const billGeo = paintedSphere((p) => layer(BILL, [BILL_DARK, smooth(0, -0.8, p.y)], ['#ffc060', smooth(0.5, 0.9, p.y) * 0.5]));
const wingGeo = paintedSphere((p) => layer(WHITE, [SHADE, smooth(-0.2, -0.9, p.y)]));
const legGeo = capsule(0.035, 0.2, solid(BILL));
const footGeo = paintedSphere((p) => layer(BILL, [BILL_DARK, smooth(0, -0.8, p.y)]));
const tailGeo = paintedSphere(solid(WHITE));

/** Puddles the duck: plump pear body, big round head, broad glossy bill and webbed feet. */
export function Duck({ rig, castShadow }: ModelProps) {
  return (
    <group>
      {[1, -1].map((s, i) => (
        <group key={s} ref={(o) => void (rig.legs[i] = o)} position={[s * 0.13, 0.25, 0.02]}>
          <Part geo={legGeo} scale={1} gloss castShadow={castShadow} />
          {/* Webbed foot: a flat paddle with three rounded toes */}
          <Part geo={footGeo} at={[0, -0.21, 0.06]} scale={[0.1, 0.025, 0.12]} gloss castShadow={castShadow} />
          {[-0.05, 0, 0.05].map((x) => (
            <Part key={x} geo={footGeo} at={[x, -0.21, 0.15]} scale={[0.032, 0.022, 0.04]} gloss castShadow={castShadow} />
          ))}
        </group>
      ))}
      <group ref={(o) => void (rig.body = o)} position={[0, 0.55, 0]}>
        <Part geo={bodyGeo} scale={[0.31, 0.34, 0.3]} castShadow={castShadow} />
        <group ref={(o) => void (rig.tail[0] = o)} position={[0, -0.02, -0.28]}>
          <Part geo={tailGeo} at={[0, 0.06, -0.04]} rotation={[-0.8, 0, 0]} scale={[0.09, 0.12, 0.05]} castShadow={castShadow} />
        </group>
        {[1, -1].map((s, i) => (
          <group key={s} ref={(o) => void (rig.arms[i] = o)} position={[s * 0.27, 0.12, -0.02]}>
            <Part geo={wingGeo} at={[s * 0.03, -0.14, -0.02]} rotation={[0.15, 0, s * 0.12]} scale={[0.07, 0.19, 0.17]} castShadow={castShadow} />
          </group>
        ))}
        <group ref={(o) => void (rig.head = o)} position={[0, 0.44, 0.04]}>
          <Part geo={headGeo} scale={[0.27, 0.26, 0.25]} castShadow={castShadow} />
          {/* Broad, flat bill: upper and lower mandible */}
          <Part geo={billGeo} at={[0, -0.04, 0.24]} scale={[0.16, 0.05, 0.13]} gloss castShadow={castShadow} />
          <Part geo={billGeo} at={[0, -0.085, 0.21]} scale={[0.13, 0.035, 0.1]} gloss castShadow={castShadow} />
          {[1, -1].map((s) => (
            <Part key={s} geo={footGeo} at={[s * 0.035, -0.005, 0.32]} scale={0.01} gloss castShadow={false} />
          ))}
          <GlossyEye rig={rig} index={0} position={[0.11, 0.06, 0.21]} size={0.045} rotation={[0, 0.4, 0]} />
          <GlossyEye rig={rig} index={1} position={[-0.11, 0.06, 0.21]} size={0.045} rotation={[0, -0.4, 0]} />
        </group>
      </group>
    </group>
  );
}
