import { create } from 'zustand';
import { isCharacterId, type CharacterId } from '../characters';
import { loadJSON, saveJSON } from './storage';

export type Quality = 'high' | 'low';

export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  quality: Quality;
  bramble: boolean;
  screenShake: boolean;
  showTouchControls: 'auto' | 'on' | 'off';
  character: CharacterId;
  /** Render at half resolution with crisp, unsmoothed pixels. */
  retroPixels: boolean;
}

const KEY = 'junglerumble.settings.v1';

const prefersLow =
  typeof navigator !== 'undefined' &&
  ((navigator.hardwareConcurrency ?? 8) <= 4 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));

const DEFAULTS: Settings = {
  musicVolume: 0.6,
  sfxVolume: 0.8,
  muted: false,
  quality: prefersLow ? 'low' : 'high',
  bramble: true,
  screenShake: true,
  showTouchControls: 'auto',
  character: 'xenguin',
  retroPixels: false,
};

interface SettingsStore extends Settings {
  set: (patch: Partial<Settings>) => void;
}

const loaded = loadJSON(KEY, DEFAULTS);
if (!isCharacterId(loaded.character)) loaded.character = DEFAULTS.character;

export const useSettings = create<SettingsStore>((set, get) => ({
  ...loaded,
  set: (patch) => {
    set(patch);
    const { set: _omit, ...rest } = get();
    void _omit;
    saveJSON(KEY, rest);
  },
}));
