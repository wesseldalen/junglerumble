import { useEffect, useRef, useState } from 'react';
import { inputManager, type VirtualButton } from '../game/input/InputManager';
import { useGame } from '../game/state/gameStore';
import { useStats } from '../game/state/statsStore';
import { formatDistance, formatTime } from './common';
import { Icon } from './icons';

export function Hud({ touch }: { touch: boolean }) {
  const hud = useGame((s) => s.hud);
  const pause = useGame((s) => s.pause);
  const best = useStats((s) => s.stats.bestDistance);
  const danger = hud.chaseGap === null ? 0 : Math.max(0, Math.min(1, 1 - (hud.chaseGap - 3) / 10));
  return (
    <div className={`hud ${touch ? 'has-touch' : ''}`}>
      <div className="danger-edge" style={{ opacity: danger }} />
      <div className="hud-top">
        <div className="hud-score">
          <b>{formatDistance(hud.distance)}</b>
          <span>
            {formatTime(hud.time)}
            {best > 0 && <> · Best {formatDistance(best)}</>}
          </span>
        </div>
        <button className="pause-btn" onClick={pause} aria-label="Pause">
          <Icon.Pause />
        </button>
      </div>
    </div>
  );
}

function TouchButton({ button, className, children }: { button: VirtualButton; className: string; children: React.ReactNode }) {
  const [down, setDown] = useState(false);
  const pointers = useRef(new Set<number>());
  const update = () => {
    const isDown = pointers.current.size > 0;
    setDown(isDown);
    inputManager.setVirtual(button, isDown);
  };
  useEffect(() => () => inputManager.setVirtual(button, false), [button]);
  return (
    <div
      className={`tbtn ${className} ${down ? 'down' : ''}`}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        pointers.current.add(e.pointerId);
        update();
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId);
        update();
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId);
        update();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </div>
  );
}

export function TouchControls() {
  return (
    <div className="touch">
      <TouchButton button="left" className="left">
        <Icon.Arrow dir="left" />
      </TouchButton>
      <TouchButton button="right" className="right">
        <Icon.Arrow dir="right" />
      </TouchButton>
      <TouchButton button="sprint" className="sprint">
        <Icon.Sprint />
      </TouchButton>
      <TouchButton button="jump" className="jump">
        <Icon.Up />
      </TouchButton>
    </div>
  );
}

export function Banner() {
  const banner = useGame((s) => s.banner);
  if (!banner) return null;
  return (
    <div className="banner" key={banner.id} style={banner.accent ? ({ '--biome': banner.accent } as React.CSSProperties) : undefined}>
      <i className="banner-rule" />
      <h3>{banner.title}</h3>
      <p>{banner.subtitle}</p>
    </div>
  );
}

export function Flash() {
  const flash = useGame((s) => s.flash);
  if (!flash) return null;
  return <div key={flash.id} className={`flash ${flash.kind}`} />;
}
