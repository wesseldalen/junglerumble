import type { CharacterId } from '../../game/characters';
import type { AnimationState } from '../../game/types';
import { blit, cached, fromMap, rect, type Ctx, type Sprite } from '../gfx';

/** Everything needed to draw a runner in one frame. Screen-space position of the feet. */
export interface Figure {
  character: CharacterId;
  anim: AnimationState;
  animTime: number;
  facing: 1 | -1;
  vx: number;
  vy: number;
  sprinting: boolean;
}

interface CharacterArt {
  /** Body facing right, without feet. Outlined automatically. */
  body: string[];
  pal: Record<string, string>;
  foot: string;
  /** Optional extra part drawn behind the body (monkey tail). */
  tail?: string;
}

const ART: Record<CharacterId, CharacterArt> = {
  xenguin: {
    body: [
      '....BBBBBB......',
      '..BBbbbbbbBB....',
      '.Bbbbbbbbbbbb...',
      '.bbbbbbwwwwwb...',
      'bbbbbbwwwwkWwb..',
      'bbbbbbwwwwkkwb..',
      'bbbbbbwwwwwwoooo',
      'bbbbbwwpwwwooo..',
      'fbbbbwwwwwwwwb..',
      'ffbbwwwwwwwwwb..',
      'ffbbwwwwwwwwwb..',
      '.fbbwwwwwwwwwb..',
      '.bbbwwwwwwwwwb..',
      '.bbbbwwwwwwwbb..',
      '..bbbbwwwwwbb...',
      '...bbbbbbbbb....',
    ],
    pal: { B: '#4a72d0', b: '#2c428e', f: '#1f2f6a', w: '#f4f6ff', k: '#141428', W: '#ffffff', o: '#ff9a2a', p: '#ffb0c0' },
    foot: '#ff9a2a',
  },
  trirectankey: {
    body: [
      '.....mmmmmm.....',
      '...mmMMMMMMmm...',
      '..mMMmmmmmmmMm..',
      '.pmmmmmffffmmm..',
      'ppmmmmffffffff..',
      'ppmmmfffkWfkWf..',
      '.pmmmfffkkfkkff.',
      '..mmmffffffffff.',
      '..mmmmffffkkkf..',
      '...mmmmffffff...',
      '....mmmmmmmm....',
      '...mmmffffmmm...',
      '..mmmffffffmma..',
      '..mmmffffffmma..',
      '..mmmmffffmmm...',
      '...mmmmmmmmm....',
    ],
    pal: { m: '#8a4a26', M: '#b4683a', f: '#f2c491', p: '#e88a8a', k: '#1a1010', W: '#ffffff', a: '#6a3418' },
    foot: '#6a3418',
    tail: '#8a4a26',
  },
  crabylon: {
    body: [
      '.....ww....ww.....',
      '.....kw....kw.....',
      '......r....r......',
      '.RR...r....r...RR.',
      'RrR...r....r...RrR',
      'Rr....r....r....rR',
      'RrR...RRRRRR...RrR',
      '.RrR.RRrrrrRR.RrR.',
      '..RrRrrrrrrrrRrR..',
      '...rrrrrrrrrrrr...',
      '..rrrrrrrrrrrrrr..',
      '..rrrrkrrrrkrrrr..',
      '..drrrrkkkkrrrrd..',
      '...ddrrrrrrrrdd...',
      '....dddddddddd....',
    ],
    pal: { R: '#ff7a5a', r: '#e2402e', d: '#a8281e', w: '#ffffff', k: '#1a1010' },
    foot: '#a8281e',
  },
  frogaxon: {
    body: [
      '..GGG....GGG....',
      '.GwwwG..GwwwG...',
      '.GwwkG..GwwkG...',
      '.GwwkGGGGwwkG...',
      'GgGGGggggGGGgG..',
      'gggggggggggggp..',
      'gggggggggggggg..',
      'gggggggkkkkkkk..',
      'ggggggggggggg...',
      '.gggyyyyyyyggg..',
      '.ggyyyyyyyyygg..',
      'gggyyyyyyyyyggg.',
      'g.gyyyyyyyyyg.g.',
      '..gggyyyyyggg...',
      '...ggggggggg....',
    ],
    pal: { G: '#9ae86a', g: '#4cb03a', y: '#e8f5a0', w: '#ffffff', k: '#16301a', p: '#ff9ab0' },
    foot: '#3a8a2c',
  },
};

function bodySprite(id: CharacterId): Sprite {
  const art = ART[id];
  const w = Math.max(...art.body.map((r) => r.length));
  // Anchor at the bottom centre of the body.
  const s = fromMap(`char-${id}`, art.body, art.pal, Math.floor(w / 2), art.body.length, true);
  return s;
}

/** Feet offsets [backX, backLift, frontX, frontLift] relative to the body centre. */
const RUN_FEET: [number, number, number, number][] = [
  [-5, 0, 2, 0],
  [-3, 1, 0, 0],
  [1, 0, -4, 0],
  [-1, 0, -2, 1],
];

function footSprite(id: CharacterId) {
  const color = ART[id].foot;
  return cached(`foot-${id}`, 4, 2, 0, 0, (ctx) => rect(ctx, 0, 0, 4, 2, color));
}

function drawTail(ctx: Ctx, x: number, y: number, dir: number, t: number, color: string) {
  const s = cached(`tail-${color}`, 7, 9, 0, 0, (c) => {
    rect(c, 0, 6, 2, 2, color);
    rect(c, 1, 4, 2, 2, color);
    rect(c, 2, 2, 2, 2, color);
    rect(c, 3, 0, 3, 2, color);
    rect(c, 5, 1, 2, 3, color);
  });
  const wag = Math.round(Math.sin(t * 6));
  blit(ctx, s, x - dir * 9, y - 9 + wag, { flipX: dir > 0 });
}

/**
 * Draws a runner with its feet at screen pixel (x, y). Animation is done by moving whole
 * pixel parts (bob, feet cycle, squash) so the sprite never smears.
 */
export function drawCharacter(ctx: Ctx, f: Figure, x: number, y: number) {
  const art = ART[f.character];
  const body = bodySprite(f.character);
  const foot = footSprite(f.character);
  const flip = f.facing < 0;
  const dir = f.facing;
  const t = f.animTime;

  let bob = 0;
  let feet: [number, number, number, number] = [-5, 0, 1, 0];
  let flipY = false;
  let sy = 1;

  switch (f.anim) {
    case 'idle':
      bob = Math.floor(t * 2.2) % 2 === 0 ? 0 : 1;
      break;
    case 'run': {
      const frame = Math.floor(t * (f.sprinting ? 15 : 11)) % 4;
      feet = RUN_FEET[frame];
      bob = frame % 2 === 0 ? 0 : -1;
      break;
    }
    case 'jump':
      feet = [-4, 2, 1, 3];
      bob = -1;
      break;
    case 'fall':
      feet = [-6, 0, 2, -1];
      break;
    case 'land':
      bob = 1;
      sy = 0.88;
      break;
    case 'victory': {
      const hop = Math.abs(Math.sin(t * 7));
      y -= Math.round(hop * 7);
      feet = hop > 0.3 ? [-4, 1, 1, 1] : [-5, 0, 1, 0];
      break;
    }
    case 'eliminated': {
      // Classic knock-out: pop up, flip over and drop off the screen.
      const tt = Math.max(0, t - 0.25);
      y += Math.round(-90 * tt + 260 * tt * tt);
      flipY = true;
      break;
    }
  }

  const bodyBottom = y - 2 + bob;
  if (art.tail && !flipY) drawTail(ctx, x, bodyBottom - 2, dir, t, art.tail);

  if (!flipY) {
    const [bx, bl, fx, fl] = feet;
    blit(ctx, foot, x + (flip ? -bx - 4 : bx), y - 2 - bl);
    blit(ctx, foot, x + (flip ? -fx - 4 : fx), y - 2 - fl);
  }
  if (flipY) blit(ctx, body, x, bodyBottom - body.img.height + 2, { flipX: flip, flipY: true });
  else blit(ctx, body, x, bodyBottom, { flipX: flip, sy });
}

/** Height of the drawn body in pixels (for hit areas in the character select). */
export const CHARACTER_HEIGHT = 18;
