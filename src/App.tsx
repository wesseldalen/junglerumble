import { Canvas } from '@react-three/fiber';
import { Suspense, lazy, useEffect, useState } from 'react';
import * as THREE from 'three';
import { audio } from './audio/AudioEngine';
import { inputManager } from './game/input/InputManager';
import { JUNGLE_LEVEL, levelForUrl } from './game/level';
import { CHARACTERS } from './game/characters';
import { useGame } from './game/state/gameStore';
import { useSettings } from './game/state/settingsStore';
import { cameraShake } from './render/camera/CameraRig';
import { ParticleRenderer } from './render/effects/Particles';
import { PostFX } from './render/effects/PostFX';
import { MenuScene } from './render/MenuScene';
import { JungleEnvironment } from './render/world/JungleEnvironment';
import { GameUI } from './ui/GameUI';

const PLAY_LEVEL = levelForUrl();

// Gameplay (and the Rapier WASM physics engine) is split into its own chunk so the menu appears
// fast; it is preloaded in the background while the player is on the menu.
const loadGameScene = () => import('./render/GameScene');
const GameScene = lazy(() => loadGameScene().then((m) => ({ default: m.GameScene })));

/** Keeps audio, input and global options in sync with app state. */
function useAppEffects() {
  const { musicVolume, sfxVolume, muted, screenShake } = useSettings();
  useEffect(() => audio.setVolumes(musicVolume, sfxVolume, muted), [musicVolume, sfxVolume, muted]);
  useEffect(() => {
    cameraShake.enabled = screenShake;
  }, [screenShake]);

  useEffect(() => {
    const preload = window.setTimeout(() => void loadGameScene(), 1200);
    inputManager.attach();
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    const onKey = (e: KeyboardEvent) => {
      const g = useGame.getState();
      if (g.phase === 'select') {
        // Choose with ←/→ (or A/D), start with Enter, back with Escape.
        const ids = CHARACTERS.map((c) => c.id);
        const cur = ids.indexOf(useSettings.getState().character);
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') useSettings.getState().set({ character: ids[(cur + ids.length - 1) % ids.length] });
        else if (e.code === 'ArrowRight' || e.code === 'KeyD') useSettings.getState().set({ character: ids[(cur + 1) % ids.length] });
        else if (e.code === 'Escape') g.toMenu();
        else if (e.code === 'Enter') {
          e.preventDefault();
          g.startRun();
        }
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (g.overlay !== 'none') g.setOverlay('none');
        else if (g.phase === 'playing') g.pause();
        else if (g.phase === 'paused') g.resume();
      } else if (e.code === 'Enter' && (g.phase === 'gameover' || g.phase === 'victory')) {
        e.preventDefault();
        g.restart();
      } else if (e.code === 'KeyR' && g.phase === 'paused') {
        g.restart();
      }
    };
    window.addEventListener('keydown', onKey);
    // Auto-pause when the tab is hidden.
    const onVisibility = () => {
      if (document.hidden) useGame.getState().pause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(preload);
      inputManager.detach();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
}

function Loading() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setVisible(false), 400);
    return () => window.clearTimeout(t);
  }, []);
  if (!visible) return null;
  return (
    <div className="loading">
      <div>
        <div className="spinner" />
        Growing the jungle…
      </div>
    </div>
  );
}

export default function App() {
  useAppEffects();
  const phase = useGame((s) => s.phase);
  const runId = useGame((s) => s.runId);
  const quality = useSettings((s) => s.quality);
  const retroPixels = useSettings((s) => s.retroPixels);
  const high = quality === 'high';
  const inRun = phase !== 'menu' && phase !== 'select';

  return (
    <div className="app">
      <Canvas
        key={`${quality}-${retroPixels}`}
        className={retroPixels ? 'pixelated' : undefined}
        shadows={high ? { type: THREE.PCFShadowMap } : false}
        dpr={retroPixels ? 0.5 : high ? [1, 2] : [1, 1.25]}
        gl={{ antialias: !high && !retroPixels, powerPreference: 'high-performance', stencil: false }}
        camera={{ fov: 20, near: 1, far: 500, position: [0, 4, 34] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NeutralToneMapping;
          gl.toneMappingExposure = 1;
        }}
      >
        <Suspense fallback={null}>
          <JungleEnvironment level={JUNGLE_LEVEL} quality={quality} />
          {inRun ? <GameScene key={runId} level={PLAY_LEVEL} /> : <MenuScene level={JUNGLE_LEVEL} />}
          <ParticleRenderer />
          {high && <PostFX retroPixels={retroPixels} />}
        </Suspense>
      </Canvas>
      <GameUI />
      <Loading />
    </div>
  );
}
