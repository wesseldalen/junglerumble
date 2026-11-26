import { LevelBuilder } from './LevelBuilder';
import type { LevelDef } from './types';

/**
 * "The Jungle Run" — five handcrafted sections, from gentle introduction to the final canopy.
 * Geometry is tuned against PLAYER constants: ~3.2m jump apex, ~5.5m running jump, ~7.5m sprint jump.
 */
export function createJungleLevel(): LevelDef {
  const b = new LevelBuilder();

  // ───────────────────────── Section 1: The Green Entrance ─────────────────────────
  b.section('The Green Entrance', 'entrance', -16, 98);
  b.ground(-16, 14, 0);
  b.ground(17, 29, 0);
  b.enemy({ type: 'snail', x: 23, y: 0, minX: 19.5, maxX: 26.5, speed: 0.8 });
  b.ground(29, 37, 1.4);
  b.crates(33.5, 1.4);
  b.ground(41, 49, 0.6);
  b.enemy({ type: 'caterpillar', x: 43.5, y: 0.6, minX: 41.8, maxX: 45, speed: 1.2 });
  b.island(52, 55.5, 2.4);
  b.island(58.5, 62, 3.6);
  b.ground(65, 74, 1.6);
  b.crates(70.5, 1.6, 2);
  b.bridge(74, 86, 1.6);
  b.ground(86, 106, 1.6);
  b.enemy({ type: 'boar', x: 95, y: 1.6, minX: 88, maxX: 100 });

  // ───────────────────────── Section 2: The Mushroom Forest ─────────────────────────
  b.section('The Mushroom Forest', 'mushroom', 98, 196);
  b.mushroom(103.6, 1.9, 1.6, 21);
  b.ground(106, 114, 6.8);
  b.swing(121.5, 6.4, 3, 7.5, 0.68, 4.2);
  b.ground(129, 136, 5.6);
  b.hazard({ type: 'tnt', x: 132.2, y: 5.6, variant: 'crate' });
  // Spaced for a plain bounce (~6.8m); holding jump bounces a bit further, steer to land.
  b.mushroom(141.5, 3.6, -3.6, 20, 4, 1.1);
  b.mushroom(149, 4.4, -3.6, 20, 3.4, 1.1);
  b.mushroom(156.5, 3.6, -3.6, 20, 3.4, 1.1);
  b.ground(160, 168, 2.4);
  b.enemy({ type: 'sporecap', x: 166.2, y: 2.4 });
  b.moving(169, 172, 2.4, 0, 5, 4.5, 'wood');
  b.ground(174, 182, 7.6);
  b.seesaw(184.3, 189.3, 6.4);
  b.island(191, 194, 4.6);

  // ───────────────────────── Section 3: The Ancient Ruins ─────────────────────────
  b.section('The Ancient Ruins', 'ruins', 196, 306);
  b.ground(196, 206, 2.4, 'stone');
  b.ground(206, 222, 1.2, 'stone');
  b.crates(216.8, 1.2);
  b.hazard({ type: 'spikes', x: 212.25, y: 1.2, w: 3.5 });
  b.hazard({ type: 'spikes', x: 203.2, y: 2.4, w: 1.4 });
  b.ground(225, 227, 3.2, 'ruin');
  b.ground(230.5, 233.5, 4.6, 'ruin');
  b.bridge(233.5, 247.5, 4.6, true);
  b.ground(247.5, 261, 4.6, 'stone');
  b.hazard({ type: 'swinglog', x: 253.2, y: 13.4, length: 7.2, amp: 1.0, period: 3.6 });
  b.crumble(263.5, 266.5, 5.4);
  b.crumble(269, 272, 6.4);
  b.crumble(274.5, 277, 4.7);
  b.ground(277, 294, 4.4, 'stone');
  b.hazard({ type: 'crusher', x: 283.5, y: 10.2, groundY: 4.4, w: 2.6, period: 3.4 });
  b.hazard({ type: 'crusher', x: 288.4, y: 10.2, groundY: 4.4, w: 2.6, period: 3.4, phase: 0.5 });
  b.ground(294, 297.5, 5.4, 'ruin');
  b.hazard({ type: 'darttrap', x: 293.9, y: 5.15, period: 2.1, range: 5 });
  b.moving(298.5, 301.5, 6, 4.5, 0, 3.6, 'stone');

  // ───────────────────────── Section 4: The Deep Jungle ─────────────────────────
  b.section('The Deep Jungle', 'deep', 306, 416);
  b.ground(306.5, 316, 5);
  b.ground(316, 334, 2);
  b.enemy({ type: 'beetle', x: 324, y: 2, minX: 317.5, maxX: 331.5, speed: 2.4 });
  b.hazard({ type: 'tnt', x: 333.2, y: 2, variant: 'barrel' });
  b.ground(338, 352, 2);
  b.hazard({ type: 'thornbush', x: 341.2, y: 2 });
  b.hazard({ type: 'rock', x: 345, y: 16, groundY: 2, trigger: 5 });
  b.hazard({ type: 'rock', x: 349.2, y: 16, groundY: 2, trigger: 3 });
  b.block(354.6, 357.2, 2.8, 0.9, 'log');
  b.enemy({ type: 'wasp', x: 356, y: 7.9, ampX: 3, ampY: 0.6, period: 3.6 });
  b.ground(360, 388.5, 2.6);
  b.enemy({ type: 'roller', x: 372, y: 2.6, minX: 362.8, maxX: 375.5, speed: 5.5 });
  b.snapjaw(381.5, 2.6);
  b.block(391, 393, 4, 0.8, 'branch');
  b.block(396, 397.8, 5.4, 0.8, 'branch');
  b.block(400.8, 402.8, 4.6, 0.8, 'branch');
  b.hazard({ type: 'branch', x: 396.9, y: 17, groundY: -10, trigger: 4.5 });
  b.ground(404.5, 408.5, 4);
  b.ground(412.5, 422, 4);
  b.enemy({ type: 'caterpillar', x: 415, y: 4, minX: 413.2, maxX: 416.8, speed: 1.1 });
  b.enemy({ type: 'frog', x: 406.5, y: 4, x2: 413.8, y2: 4, period: 2.2 });

  // ───────────────────────── Section 5: The Final Canopy ─────────────────────────
  b.section('The Final Canopy', 'canopy', 416, 512);
  b.mushroom(419.5, 4.3, 4, 21);
  b.block(422.5, 430, 9.6, 1.1, 'branch');
  b.moving(432, 435, 9.6, 0, 3, 4);
  b.moving(438, 441, 12.2, 5, 0, 4, 'leaf', 0.5);
  b.enemy({ type: 'bird', x: 445.5, y: 15.5, ampX: 2.5 });
  b.crumble(448.5, 452, 12, 'branch');
  b.block(455, 466, 11.2, 1.1, 'branch');
  b.hazard({ type: 'barrels', x: 465.4, y: 11.2, dir: -1, range: 10.6, period: 2.6 });
  b.hazard({ type: 'branch', x: 460.5, y: 23, groundY: 11.2, trigger: 3.5 });
  b.block(467.5, 469.3, 12, 0.8, 'branch');
  b.block(473.2, 475, 12.9, 0.8, 'branch');
  b.block(477.4, 479.2, 12.2, 0.8, 'branch');
  b.mushroom(483, 11, -3.6, 21);
  b.block(487, 512, 14, 2.6, 'island');

  return b.build({
    name: 'The Jungle Run',
    start: { x: 0, y: 1.2 },
    goal: { x: 506, y: 14 },
    killY: -3.4,
    waterY: -3.6,
    length: 512,
  });
}
