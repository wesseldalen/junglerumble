import { useFrame, useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import type { LevelDef } from '../../game/level/types';
import { paletteAt } from './palettes';

/**
 * Bright, toy-like turquoise water: a satin standard material (keeps lighting and fog) with
 * soft animated ripple bands and a white foam line where it meets the shore and the camera.
 */
export function Water({ level }: { level: LevelDef }) {
  const { camera } = useThree();
  const { mat, uniforms } = useMemo(() => {
    const uniforms = { uTime: { value: 0 }, uGlow: { value: new THREE.Color('#5fe0a0') } };
    const m = new THREE.MeshStandardMaterial({ color: '#3fc4d8', roughness: 0.35, metalness: 0, transparent: true, opacity: 0.96, depthWrite: false });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uGlow = uniforms.uGlow;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;\nuniform float uTime;\nuniform vec3 uGlow;')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          vec2 wp = vWorldPos.xz * 0.35;
          float r1 = sin(wp.x * 2.1 + uTime * 0.9 + sin(wp.y * 1.7 + uTime * 0.6) * 1.5);
          float r2 = sin(wp.y * 2.6 - uTime * 0.7 + sin(wp.x * 1.3 - uTime * 0.5) * 1.8);
          float ripple = smoothstep(0.82, 0.95, 1.0 - abs(r1 * r2));
          totalEmissiveRadiance += uGlow * ripple * 0.35;
          // Soft white foam band along the front edge.
          totalEmissiveRadiance += vec3(0.9) * smoothstep(15.0, 18.0, vWorldPos.z);`,
        );
    };
    return { mat: m, uniforms };
  }, []);

  useFrame((_, dt) => {
    uniforms.uTime.value += dt;
    const p = paletteAt(level, camera.position.x);
    mat.color.copy(p.water);
    uniforms.uGlow.value.copy(p.waterGlow);
  });

  const width = level.length + 220;
  return (
    <mesh material={mat} position={[level.length / 2, level.waterY, -47]} rotation-x={-Math.PI / 2} receiveShadow>
      <planeGeometry args={[width, 130, 1, 1]} />
    </mesh>
  );
}
