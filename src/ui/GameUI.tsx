import { useEffect, useState } from 'react';
import { useGame } from '../game/state/gameStore';
import { useSettings } from '../game/state/settingsStore';
import { HowToPlayPanel, SettingsPanel, StatsPanel } from './Panels';
import { CharacterSelect, MainMenu, PauseMenu, ResultScreen } from './Screens';
import { Banner, Flash, Hud, TouchControls } from './Hud';

function useIsTouchDevice() {
  const [touch, setTouch] = useState(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches);
  useEffect(() => {
    const onTouch = () => setTouch(true);
    window.addEventListener('touchstart', onTouch, { once: true });
    return () => window.removeEventListener('touchstart', onTouch);
  }, []);
  return touch;
}

export function GameUI() {
  const phase = useGame((s) => s.phase);
  const overlay = useGame((s) => s.overlay);
  const setOverlay = useGame((s) => s.setOverlay);
  const touchSetting = useSettings((s) => s.showTouchControls);
  const touchDevice = useIsTouchDevice();
  const showTouch = touchSetting === 'on' || (touchSetting === 'auto' && touchDevice);
  const inRun = phase !== 'menu' && phase !== 'select';
  const close = () => setOverlay('none');

  return (
    <div className="ui">
      {inRun && <Hud touch={showTouch} />}
      {phase === 'playing' && showTouch && <TouchControls />}
      {inRun && <Banner />}
      <Flash />

      {phase === 'menu' && overlay === 'none' && <MainMenu />}
      {phase === 'select' && <CharacterSelect />}
      {phase === 'paused' && overlay === 'none' && <PauseMenu />}
      {phase === 'gameover' && <ResultScreen won={false} />}
      {phase === 'victory' && <ResultScreen won />}

      {overlay === 'settings' && <SettingsPanel onClose={close} inGame={inRun} />}
      {overlay === 'howto' && <HowToPlayPanel onClose={close} />}
      {overlay === 'stats' && <StatsPanel onClose={close} />}
    </div>
  );
}
