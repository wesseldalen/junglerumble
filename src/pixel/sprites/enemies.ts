import type { EnemyRuntime } from '../../game/types';
import { blit, cached, disc, ellipse, line, px, rect, spike, type Ctx, type Sprite } from '../gfx';

/*
 * Enemy sprites. Each one is painted once per animation frame into a small cached canvas
 * (auto-outlined), facing right; the renderer mirrors them.
 */

const ladybug = (frame: number) =>
  cached(`beetle${frame}`, 18, 12, 9, 12, (c) => {
    // legs
    for (const lx of [4, 9, 14]) rect(c, lx + (frame ? 1 : 0), 10, 2, 2, '#1a1226');
    ellipse(c, 8, 6, 7, 5, '#e8302a');
    rect(c, 1, 6, 15, 4, '#e8302a');
    rect(c, 3, 2, 8, 2, '#ff6a50');
    line(c, 8, 1, 8, 10, '#1a1226');
    for (const [dx, dy] of [[4, 5], [12, 4], [5, 8], [11, 8]]) disc(c, dx, dy, 1, '#1a1226');
    ellipse(c, 15, 7, 3, 3, '#2a2236');
    px(c, 16, 6, '#ffffff');
  });

const bee = (frame: number) =>
  cached(`bee${frame}`, 16, 14, 8, 8, (c) => {
    // wings
    if (frame) ellipse(c, 6, 3, 3, 2, '#e8fbff');
    else ellipse(c, 5, 5, 4, 1, '#e8fbff');
    ellipse(c, 8, 8, 6, 4, '#ffd23a');
    rect(c, 5, 4, 2, 9, '#2a1e1e');
    rect(c, 9, 4, 2, 9, '#2a1e1e');
    rect(c, 0, 8, 2, 1, '#2a1e1e');
    disc(c, 13, 7, 2, '#ffd23a');
    px(c, 14, 6, '#1a1226');
    line(c, 13, 4, 15, 1, '#2a1e1e');
  });

const bird = (frame: number) =>
  cached(`bird${frame}`, 18, 14, 9, 7, (c) => {
    ellipse(c, 8, 7, 6, 5, '#3aa0f0');
    ellipse(c, 9, 9, 4, 3, '#cfeeff');
    // tail
    rect(c, 0, 5, 3, 2, '#2a74c4');
    // wing up / down
    if (frame) {
      rect(c, 4, 1, 5, 4, '#2a74c4');
      rect(c, 6, 0, 3, 1, '#2a74c4');
    } else {
      rect(c, 4, 8, 6, 4, '#2a74c4');
    }
    disc(c, 12, 5, 1, '#ffffff');
    px(c, 13, 5, '#1a1226');
    rect(c, 14, 6, 3, 2, '#ffb02a');
  });

const boar = (frame: number) =>
  cached(`boar${frame}`, 24, 17, 12, 17, (c) => {
    for (const [lx, o] of [[4, 0], [8, 1], [15, 0], [19, 1]]) rect(c, lx, 13 + (frame === o ? -1 : 0), 3, 4, '#4a2a1e');
    ellipse(c, 11, 8, 10, 6, '#8a5a3a');
    // bristly back
    for (let i = 3; i < 18; i += 3) rect(c, i, 1, 2, 3, '#5a3624');
    ellipse(c, 19, 9, 5, 5, '#9a6a48');
    rect(c, 21, 10, 3, 3, '#e8a090');
    px(c, 22, 11, '#5a2a2a');
    // tusk
    rect(c, 20, 13, 1, 2, '#fff6e0');
    // eye (angry brow)
    rect(c, 18, 6, 2, 2, '#1a1226');
    rect(c, 17, 5, 3, 1, '#3a1e14');
    // ear
    rect(c, 15, 2, 3, 3, '#6a3e28');
    rect(c, 0, 6, 2, 1, '#5a3624');
  });

const snail = (hidden: boolean) =>
  cached(`snail${hidden ? 1 : 0}`, 20, 14, 10, 14, (c) => {
    if (!hidden) {
      rect(c, 2, 10, 17, 4, '#b0e070');
      rect(c, 15, 4, 3, 8, '#b0e070');
      line(c, 16, 4, 15, 0, '#8ac050');
      line(c, 17, 4, 19, 1, '#8ac050');
      px(c, 15, 0, '#1a1226');
      px(c, 19, 1, '#1a1226');
      px(c, 17, 7, '#1a1226');
    }
    disc(c, 8, 7, 6, '#ff9a3a');
    disc(c, 8, 7, 4, '#ffb862');
    disc(c, 8, 7, 2, '#d8702a');
    px(c, 8, 7, '#ffd08a');
    if (hidden) rect(c, 3, 12, 11, 2, '#d8702a');
  });

const caterpillarSeg = (head: boolean) =>
  cached(`cater${head ? 1 : 0}`, 9, 9, 4, 9, (c) => {
    disc(c, 4, 4, 4, head ? '#ffb43a' : '#8ad84a');
    rect(c, 2, 1, 3, 1, head ? '#ffd88a' : '#c4f080');
    if (head) {
      px(c, 6, 3, '#1a1226');
      rect(c, 5, 6, 2, 1, '#a8401e');
      line(c, 5, 0, 7, -2, '#3a2a1e');
    } else {
      px(c, 4, 6, '#3f8a2a');
    }
  });

const hopper = (air: boolean) =>
  cached(`hopper${air ? 1 : 0}`, 16, 12, 8, 12, (c) => {
    if (air) {
      rect(c, 0, 9, 5, 2, '#5a8a2a');
      rect(c, 11, 9, 5, 2, '#5a8a2a');
    } else {
      rect(c, 1, 9, 4, 3, '#5a8a2a');
      rect(c, 11, 9, 4, 3, '#5a8a2a');
    }
    ellipse(c, 8, 7, 7, 4, '#8a5ad0');
    ellipse(c, 8, 9, 5, 2, '#e8d0ff');
    disc(c, 5, 3, 2, '#8a5ad0');
    disc(c, 11, 3, 2, '#8a5ad0');
    px(c, 6, 2, '#ffffff');
    px(c, 12, 2, '#ffffff');
    px(c, 6, 3, '#1a1226');
    px(c, 12, 3, '#1a1226');
    rect(c, 8, 7, 6, 1, '#4a2a7a');
  });

const sporecap = (puff: number) =>
  cached(`spore${puff}`, 22, 20, 11, 20, (c) => {
    rect(c, 7, 11, 8, 9, '#f0e6d0');
    rect(c, 8, 13, 2, 2, '#1a1226');
    rect(c, 12, 13, 2, 2, '#1a1226');
    rect(c, 9, 17, 4, 1, '#8a3a6a');
    const r = 9 + puff;
    ellipse(c, 11, 9, r + 1, 6 + puff, '#a24de0');
    rect(c, 1 - puff, 9, 21 + puff * 2, 3, '#7a2ab0');
    for (const [dx, dy] of [[6, 5], [14, 4], [11, 8], [3, 9], [18, 8]]) disc(c, dx, dy, 1, '#e0b0ff');
  });

const roller = (frame: number) =>
  cached(`roller${frame}`, 24, 24, 12, 24, (c) => {
    const a0 = (frame * Math.PI) / 8;
    for (let i = 0; i < 8; i++) {
      const a = a0 + (i * Math.PI) / 4;
      line(c, 12, 12, 12 + Math.cos(a) * 11, 12 + Math.sin(a) * 11, '#e8e0f0', 2);
    }
    disc(c, 12, 12, 8, '#a24de0');
    disc(c, 10, 10, 4, '#c47af0');
    rect(c, 13, 10, 2, 3, '#ffffff');
    rect(c, 16, 10, 2, 3, '#ffffff');
    px(c, 14, 11, '#1a1226');
    px(c, 17, 11, '#1a1226');
  });

const snapHead = (open: boolean) =>
  cached(`snap${open ? 1 : 0}`, 22, 22, 11, 11, (c) => {
    disc(c, 11, 11, 10, '#d02a4a');
    disc(c, 8, 7, 3, '#ff5a7a');
    for (const [dx, dy] of [[4, 5], [16, 4], [14, 16], [5, 15]]) disc(c, dx, dy, 1, '#ffffff');
    if (open) {
      rect(c, 11, 6, 11, 10, '#3a0a1a');
      for (let i = 12; i < 21; i += 3) {
        spike(c, i + 1, 9, 1, 3, '#ffffff');
        rect(c, i, 13, 3, 3, '#ffffff');
      }
    } else {
      rect(c, 12, 11, 10, 1, '#3a0a1a');
      for (let i = 13; i < 21; i += 3) px(c, i, 10, '#ffffff');
    }
  });

const leaf = cached('snapleaf', 8, 4, 8, 2, (c) => {
  ellipse(c, 4, 2, 4, 2, '#4cb03a');
  line(c, 0, 2, 7, 2, '#2f7d33');
});

/** Defeated enemies squash flat, then vanish. */
function squash(e: EnemyRuntime) {
  if (e.alive) return 1;
  return e.deathTimer < 0.35 ? 0.4 : 0;
}

/** Draws an enemy; (sx, sy) is the screen position of its def/runtime anchor (x, y). */
export function drawEnemy(ctx: Ctx, e: EnemyRuntime, sx: number, sy: number, time: number) {
  const k = squash(e);
  if (k === 0) return;
  const flipX = e.facing < 0;
  const fr = (rate: number) => Math.floor(e.phase * rate) % 2;
  const opts = { flipX, sy: k };
  let s: Sprite | null = null;
  switch (e.def.type) {
    case 'beetle':
      s = ladybug(fr(8));
      break;
    case 'wasp':
      blit(ctx, bee(fr(18)), sx, sy, opts);
      return;
    case 'bird':
      blit(ctx, bird(e.state === 'dive' ? 0 : fr(9)), sx, sy, { ...opts, rot: e.state === 'dive' ? -0.5 * e.facing : 0 });
      return;
    case 'boar': {
      const shake = e.state === 'windup' ? (Math.floor(time * 30) % 2) : 0;
      const run = e.state === 'charge' ? fr(14) : e.state === 'stun' ? 0 : fr(5);
      blit(ctx, boar(run), sx + shake, sy, opts);
      if (e.state === 'stun' && e.alive) {
        for (let i = 0; i < 3; i++) {
          const a = time * 6 + (i * Math.PI * 2) / 3;
          rect(ctx, sx + Math.cos(a) * 8, sy - 20 + Math.sin(a) * 2, 2, 2, '#ffe24a');
        }
      }
      return;
    }
    case 'snail':
      s = snail(e.state === 'hide');
      break;
    case 'caterpillar': {
      if (!e.alive) {
        blit(ctx, caterpillarSeg(false), sx, sy, { sy: k });
        return;
      }
      // Wavy chain of segments, head at the front.
      for (let i = 3; i >= 0; i--) {
        const ox = -e.facing * i * 6;
        const oy = -Math.round(Math.max(0, Math.sin(e.phase * 10 - i * 1.3)) * 2);
        blit(ctx, caterpillarSeg(i === 0), sx + ox + e.facing * 6, sy + oy, { flipX });
      }
      return;
    }
    case 'frog':
      s = hopper(e.state === 'hop');
      break;
    case 'sporecap': {
      const puff = e.state === 'charge' ? (Math.floor(time * 20) % 2) : Math.round(e.t * 2);
      blit(ctx, sporecap(puff), sx, sy, { sy: k });
      return;
    }
    case 'roller':
      blit(ctx, roller(Math.floor(Math.abs(e.x) * 4) % 2), sx, sy, { flipX, sy: k });
      return;
    case 'snapjaw': {
      if (e.t <= 0.01) return;
      // Stem rises out of the pot.
      const top = sy - Math.round((0.4 + 1.6 * e.t) * 16);
      for (let yy = sy; yy > top; yy -= 2) rect(ctx, sx - 1 + Math.round(Math.sin(yy * 0.3 + time * 4)), yy - 2, 3, 2, '#3a9a2a');
      blit(ctx, leaf, sx, top + 10);
      blit(ctx, leaf, sx, top + 14, { flipX: true });
      blit(ctx, snapHead(e.state === 'snap' && Math.floor(time * 6) % 2 === 0), sx, top, { flipX: true });
      return;
    }
  }
  if (s) blit(ctx, s, sx, sy, opts);
}
