import type { LevelDef, SectionTheme } from '../game/level/types';

/** Limited per-section palettes, in the spirit of 16-bit console platformers. */
export interface ThemePalette {
  /** Sky bands, top to horizon. */
  sky: string[];
  cloud: string;
  cloudShade: string;
  /** Background layers, far to near. */
  far: string;
  farShade: string;
  mid: string;
  midShade: string;
  near: string;
  nearShade: string;
  /** Terrain: grass highlight / mid / shadow, soil mid / dark / pebble. */
  grass: [string, string, string];
  soil: [string, string, string];
  water: string;
  waterLight: string;
  waterDeep: string;
}

export const THEMES: Record<SectionTheme, ThemePalette> = {
  entrance: {
    sky: ['#3a7fe0', '#4a93ec', '#5fa8f4', '#7cbff8', '#a2d6fb', '#c9ecff'],
    cloud: '#ffffff', cloudShade: '#cfe6fb',
    far: '#9fd0e4', farShade: '#86bfd8',
    mid: '#4fa864', midShade: '#3d8f54',
    near: '#2e7d3e', nearShade: '#225f30',
    grass: ['#9ae84e', '#5cc63a', '#33922e'],
    soil: ['#8a5530', '#62381e', '#a8744a'],
    water: '#2fa8c8', waterLight: '#9ef0ff', waterDeep: '#1d7894',
  },
  mushroom: {
    sky: ['#5a6fd8', '#6a84e4', '#7f9bee', '#9cb4f4', '#c0cdfa', '#e6dcff'],
    cloud: '#fff6ff', cloudShade: '#dcd2f6',
    far: '#b7b2e6', farShade: '#a19ad8',
    mid: '#7a6fc0', midShade: '#6458a8',
    near: '#3f7a5a', nearShade: '#2f5e46',
    grass: ['#a6f07a', '#62c85a', '#36924a'],
    soil: ['#7a4a3a', '#563024', '#9a6a54'],
    water: '#3aa0d8', waterLight: '#b8ecff', waterDeep: '#25709e',
  },
  ruins: {
    sky: ['#3f8ae6', '#5aa0ee', '#7cb8f2', '#a8cfee', '#d8e2dc', '#fbe9cc'],
    cloud: '#fffaf0', cloudShade: '#efdcc0',
    far: '#d8c6a4', farShade: '#c4ae88',
    mid: '#a89470', midShade: '#8e7a58',
    near: '#5e8a40', nearShade: '#476a30',
    grass: ['#c4e468', '#86b83e', '#5a8a2c'],
    soil: ['#a08860', '#766244', '#c0aa80'],
    water: '#36b0b8', waterLight: '#b0fff0', waterDeep: '#22808a',
  },
  deep: {
    sky: ['#2a6cc4', '#357ed0', '#4592d8', '#62aed8', '#94d0d4', '#cdeee0'],
    cloud: '#eafff6', cloudShade: '#b8e2d2',
    far: '#7cb8a8', farShade: '#66a292',
    mid: '#2f7a52', midShade: '#236240',
    near: '#1b5232', nearShade: '#123c24',
    grass: ['#7ed84a', '#3ea838', '#227a2e'],
    soil: ['#6a4426', '#482a16', '#8a603c'],
    water: '#27a49c', waterLight: '#9ef6e4', waterDeep: '#18706a',
  },
  canopy: {
    sky: ['#3a8ef0', '#56a4f6', '#78bafa', '#a2cff6', '#d4dfe8', '#ffe6d2'],
    cloud: '#ffffff', cloudShade: '#f6d8cc',
    far: '#e8c8b8', farShade: '#d8b0a0',
    mid: '#6ab05a', midShade: '#52924a',
    near: '#3a8a3a', nearShade: '#2a6a2c',
    grass: ['#b0f060', '#6cd040', '#3e9a34'],
    soil: ['#8a5a34', '#603a20', '#aa7a50'],
    water: '#3ab8d8', waterLight: '#b4f6ff', waterDeep: '#2480a0',
  },
};

/** Section theme at world x, plus the neighbouring theme and blend amount near borders. */
export function themeAt(level: LevelDef, x: number, blend = 10): { cur: SectionTheme; next: SectionTheme; t: number } {
  const secs = level.sections;
  let i = 0;
  while (i < secs.length - 1 && x >= secs[i + 1].startX) i++;
  const cur = secs[i].theme;
  if (i < secs.length - 1 && x > secs[i + 1].startX - blend) {
    return { cur, next: secs[i + 1].theme, t: 0.5 * (1 - (secs[i + 1].startX - x) / blend) };
  }
  if (i > 0 && x < secs[i].startX + blend) {
    return { cur, next: secs[i - 1].theme, t: 0.5 * (1 - (x - secs[i].startX) / blend) };
  }
  return { cur, next: cur, t: 0 };
}
