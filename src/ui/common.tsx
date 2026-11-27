import type { ButtonHTMLAttributes } from 'react';
import { audio } from '../audio/AudioEngine';

export function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function formatDistance(m: number) {
  return `${Math.floor(m).toLocaleString('en-US')} m`;
}

export function formatNumber(n: number) {
  return n.toLocaleString('en-US');
}

/** Button with click / hover sounds. */
export function Btn({ variant, onClick, children, delay = 0, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'link' | 'small'; delay?: number }) {
  return (
    <button
      {...rest}
      className={`btn ${variant ?? ''} ${rest.className ?? ''}`}
      style={{ animationDelay: `${delay}s`, ...rest.style }}
      onPointerEnter={() => audio.play('hover')}
      onClick={(e) => {
        audio.unlock();
        audio.play('click');
        onClick?.(e);
      }}
    >
      {children}
    </button>
  );
}
