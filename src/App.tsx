import { Canvas } from '@react-three/fiber';
import { Suspense, lazy, useEffect, useState } from 'react';
import * as THREE from 'three';
import { audio } from './audio/AudioEngine';
import { inputManager } from './game/input/InputManager';
import { CHARACTERS } from './game/characters';
import { isSoloRun, useGame } from './game/state/gameStore';
import { useSettings } from './game/state/settingsStore';
import { cameraShake } from './render/camera/CameraRig';
import { ParticleRenderer } from './render/effects/Particles';
import { MenuScene } from './render/MenuScene';
import { Backdrop } from './render/world/Backdrop';
import { GameUI } from './ui/GameUI';


// Gameplay (and the Rapier WASM physics engine) is split into its own chunk so the menu appears
// fast; it is preloaded in the background while the player is on the menu.
const loadGameScene = () => import('./render/GameScene');
const GameScene = lazy(() => loadGameScene().then((m) => ({ default: m.GameScene })));
const MultiplayerCanvas = lazy(() => import('./render/MultiplayerCanvas'));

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

/**
 * The whole game renders as pixel art: the canvas is drawn at roughly PIXEL_ROWS rows and scaled
 * up with nearest-neighbour filtering by a whole number, so every pixel is a crisp square.
 */
/** Rendered rows per quality level (low = fewer pixels to shade on weaker devices). */
const PIXEL_ROWS = { high: 520, low: 360 } as const;

function pixelDpr(rows: number) {
  const device = window.devicePixelRatio || 1;
  const k = Math.max(1, Math.round((window.innerHeight * device) / rows));
  return device / k;
}

function usePixelDpr(rows: number) {
  const [dpr, setDpr] = useState(() => pixelDpr(rows));
  useEffect(() => {
    const onResize = () => setDpr(pixelDpr(rows));
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [rows]);
  return dpr;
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
        Loading
      </div>
    </div>
  );
}

export default function App() {
  useAppEffects();
  const phase = useGame((s) => s.phase);
  const runId = useGame((s) => s.runId);
  const quality = useSettings((s) => s.quality);
  const dpr = usePixelDpr(PIXEL_ROWS[quality]);
  const inRun = isSoloRun(phase);

  return (
    <div className="app">
      <Canvas
        className="pixelated"
        orthographic
        dpr={dpr}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false, depth: true, alpha: false }}
        camera={{ near: 1, far: 300, position: [4, 3, 60], zoom: 40 }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NeutralToneMapping;
          gl.toneMappingExposure = 1;
          // Dev-only handle for performance checks (draw calls, memory).
          if (import.meta.env.DEV) (window as unknown as { __gl?: THREE.WebGLRenderer }).__gl = gl;
        }}
      >
        <Suspense fallback={null}>
          <Backdrop />
          {phase === 'multiplayer' ? <MultiplayerCanvas /> : inRun ? <GameScene key={runId} /> : <MenuScene />}
          <ParticleRenderer />
        </Suspense>
      </Canvas>
      <GameUI />
      <Loading />
    </div>
  );
}
