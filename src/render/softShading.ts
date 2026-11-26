import type * as THREE from 'three';

/**
 * junglerumble's shared "soft toy" shading, injected into every lit material so characters, props
 * and scenery share one look:
 *  - a gentle fresnel rim that lifts silhouettes (the velvety edge of soft materials),
 *  - shadow-side lift towards the surface colour so dark sides stay colourful, never black.
 * Call from onBeforeCompile (after any other shader edits).
 */
export function applySoftShading(shader: THREE.WebGLProgramParametersWithUniforms, rim = 0.22) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `{
      vec3 vd = normalize(vViewPosition);
      float fres = pow(1.0 - clamp(dot(normal, vd), 0.0, 1.0), 2.5);
      outgoingLight += diffuseColor.rgb * fres * ${rim.toFixed(3)};
      // Coloured shadow lift: dark areas keep the hue of the surface.
      float lum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
      outgoingLight += diffuseColor.rgb * 0.12 * (1.0 - smoothstep(0.0, 0.35, lum));
    }
    #include <opaque_fragment>`,
  );
}

/** Adds soft shading to a material, chaining any existing onBeforeCompile. */
export function soften<T extends THREE.Material>(m: T, rim = 0.22): T {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    applySoftShading(shader, rim);
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key()}|soft${rim}`;
  return m;
}
