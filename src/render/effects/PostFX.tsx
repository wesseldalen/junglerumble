import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';

/**
 * High-quality only: soft ambient occlusion for contact shading between rounded shapes, a very
 * restrained bloom (only genuinely bright things glow), a light vignette and neutral tone mapping (keeps colours saturated).
 */
export function PostFX({ retroPixels }: { retroPixels: boolean }) {
  return (
    <EffectComposer multisampling={retroPixels ? 0 : 4}>
      <N8AO aoRadius={1.2} intensity={2.2} distanceFalloff={0.6} color="#2a3a5a" halfRes quality="medium" />
      <Bloom mipmapBlur intensity={0.25} luminanceThreshold={1.1} luminanceSmoothing={0.2} />
      <Vignette offset={0.4} darkness={0.3} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  );
}
