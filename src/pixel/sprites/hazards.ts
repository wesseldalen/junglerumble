import { BARREL_RADIUS, CRUSHER_HEIGHT, ROCK_RADIUS, TNT_BLAST } from '../../game/systems/hazardSystem';
import type { HazardRuntime } from '../../game/types';
import { PPM, blit, cached, disc, ellipse, hash, line, px, rect, spike, type Ctx, type View } from '../gfx';

const spikeStrip = (w: number) =>
  cached(`spikes${w}`, w, 9, 0, 9, (c) => {
    rect(c, 0, 7, w, 2, '#5a5a6a');
    for (let x = 3; x < w - 1; x += 5) {
      spike(c, x, 7, 2, 7, '#d8dce8');
      line(c, x, 1, x, 6, '#ffffff');
    }
  });

const thornbush = cached('thornbush', 28, 24, 14, 24, (c) => {
  for (const [x, y, r] of [[8, 15, 7], [19, 14, 7], [14, 9, 8], [6, 19, 5], [22, 19, 5]]) disc(c, x, y, r, '#5a2a7a');
  for (const [x, y, r] of [[12, 7, 3], [18, 11, 3], [7, 13, 2]]) disc(c, x, y, r, '#7a3aa2');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x = 14 + Math.cos(a) * 11;
    const y = 14 + Math.sin(a) * 9;
    line(c, x, y, 14 + Math.cos(a) * 13.5, 14 + Math.sin(a) * 11.5, '#e0c0f0');
  }
  for (const [x, y] of [[10, 12], [17, 16], [15, 6]]) px(c, x, y, '#c0ff6a');
});

const rock = (frame: number) => {
  const r = Math.round(ROCK_RADIUS * PPM);
  return cached(`rock${frame}`, r * 2 + 1, r * 2 + 1, r, r, (c) => {
    disc(c, r, r, r, '#7a7268');
    disc(c, r - 2, r - 3, r - 4, '#9a9284');
    disc(c, r - 4, r - 5, 2, '#bab2a2');
    const a = frame * 1.3;
    for (let i = 0; i < 3; i++) {
      const x = r + Math.cos(a + i * 2.1) * (r - 4);
      const y = r + Math.sin(a + i * 2.1) * (r - 4);
      rect(c, x, y, 2, 2, '#5a544c');
    }
  });
};

const fallingBranch = cached('fallbranch', 50, 14, 25, 7, (c) => {
  rect(c, 1, 4, 48, 6, '#7a4a26');
  rect(c, 1, 4, 48, 2, '#9a6436');
  for (const x of [8, 22, 38]) {
    ellipse(c, x, 3, 5, 3, '#4cb03a');
    ellipse(c, x + 4, 11, 4, 2, '#3a9a2e');
  }
  rect(c, 0, 5, 2, 4, '#c08a5a');
});

const spikeBall = cached('spikeball', 30, 30, 15, 15, (c) => {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    line(c, 15, 15, 15 + Math.cos(a) * 14, 15 + Math.sin(a) * 14, '#c8ccd8', 3);
  }
  disc(c, 15, 15, 10, '#4a4a5e');
  disc(c, 12, 12, 4, '#6e6e86');
  px(c, 11, 11, '#a8a8c0');
});

const chainLink = cached('chain', 3, 3, 1, 1, (c) => {
  rect(c, 0, 0, 3, 3, '#8a8a9a');
  px(c, 1, 1, '#3a3a4a');
});

const crusher = (w: number, angry: boolean) =>
  cached(`crusher${w}${angry ? 1 : 0}`, w, Math.round(CRUSHER_HEIGHT * PPM), w >> 1, Math.round(CRUSHER_HEIGHT * PPM), (c) => {
    const h = Math.round(CRUSHER_HEIGHT * PPM);
    rect(c, 0, 0, w, h, '#8a8478');
    rect(c, 0, 0, w, 2, '#aaa496');
    rect(c, 0, h - 3, w, 3, '#5a564e');
    for (let y = 6; y < h - 4; y += 8) for (let x = (y / 8) % 2 ? 0 : 5; x < w; x += 10) rect(c, x, y, 1, 7, '#6e6a60');
    // Face
    const cx = w >> 1;
    rect(c, cx - 10, 12, 7, 5, angry ? '#ff3a3a' : '#2a2620');
    rect(c, cx + 3, 12, 7, 5, angry ? '#ff3a3a' : '#2a2620');
    rect(c, cx - 11, 9, 9, 2, '#4a463e');
    rect(c, cx + 2, 9, 9, 2, '#4a463e');
    rect(c, cx - 8, 22, 16, 3, '#2a2620');
    for (let x = cx - 7; x < cx + 8; x += 3) rect(c, x, 22, 1, 2, '#e8e4d8');
  });

const dartStatue = (glow: boolean) =>
  cached(`statue${glow ? 1 : 0}`, 20, 26, 10, 18, (c) => {
    rect(c, 1, 0, 18, 26, '#a89470');
    rect(c, 1, 0, 18, 2, '#c8b490');
    rect(c, 0, 0, 20, 4, '#8e7a58');
    // Eyes and mouth facing left
    rect(c, 3, 8, 5, 3, glow ? '#ff4a2a' : '#4a3a24');
    rect(c, 11, 8, 5, 3, glow ? '#ff4a2a' : '#4a3a24');
    rect(c, 0, 16, 7, 4, '#3a2a18');
    rect(c, 5, 22, 10, 1, '#8e7a58');
    for (let y = 4; y < 26; y += 6) px(c, 17, y, '#8e7a58');
  });

const dart = cached('dart', 12, 3, 6, 1, (c) => {
  rect(c, 2, 1, 10, 1, '#5a3a1e');
  rect(c, 0, 1, 2, 1, '#d8dce8');
  rect(c, 9, 0, 3, 3, '#e84a4a');
});

const barrel = (frame: number) => {
  const r = Math.round(BARREL_RADIUS * PPM);
  return cached(`barrel${frame}`, r * 2 + 1, r * 2 + 1, r, r, (c) => {
    disc(c, r, r, r, '#a8642e');
    disc(c, r, r, r - 2, '#c47c3c');
    const a = (frame * Math.PI) / 4;
    for (const k of [0, Math.PI / 2]) {
      line(c, r + Math.cos(a + k) * r, r + Math.sin(a + k) * r, r - Math.cos(a + k) * r, r - Math.sin(a + k) * r, '#6a3a1a');
    }
    disc(c, r, r, 1, '#3a2010');
  });
};

const tnt = (variant: string, lit: boolean) =>
  cached(`tnt${variant}${lit ? 1 : 0}`, 17, 17, 8, 17, (c) => {
    const body = lit ? '#ff6a4a' : '#d8302a';
    if (variant === 'barrel') {
      ellipse(c, 8, 9, 8, 8, body);
      rect(c, 0, 3, 17, 2, '#5a2a1a');
      rect(c, 0, 13, 17, 2, '#5a2a1a');
    } else {
      rect(c, 0, 0, 17, 17, body);
      rect(c, 0, 0, 17, 2, '#5a2a1a');
      rect(c, 0, 15, 17, 2, '#5a2a1a');
      rect(c, 0, 0, 2, 17, '#5a2a1a');
      rect(c, 15, 0, 2, 17, '#5a2a1a');
    }
    // "TNT" in 3×5 pixel letters
    const ink = '#fff4d0';
    const T = (x: number) => {
      rect(c, x, 6, 3, 1, ink);
      rect(c, x + 1, 6, 1, 5, ink);
    };
    T(2);
    rect(c, 6, 6, 1, 5, ink);
    rect(c, 9, 6, 1, 5, ink);
    px(c, 7, 7, ink);
    px(c, 8, 8, ink);
    T(12);
  });

const explosion = (frame: number) => {
  const R = Math.round(TNT_BLAST * PPM);
  return cached(`boom${frame}`, R * 2 + 1, R * 2 + 1, R, R, (c) => {
    const r = R * (0.55 + frame * 0.15);
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4 + frame;
      disc(c, R + Math.cos(a) * r * 0.45, R + Math.sin(a) * r * 0.45, r * 0.5, frame > 1 ? '#ff7a2a' : '#ffb03a');
    }
    disc(c, R, R, r * 0.55, frame > 1 ? '#ffb03a' : '#fff0a0');
    disc(c, R, R, r * 0.3, '#ffffff');
  }, false);
};

/** Draws one hazard with all its moving parts. */
export function drawHazard(ctx: Ctx, h: HazardRuntime, v: View, time: number) {
  const d = h.def;
  switch (d.type) {
    case 'spikes': {
      const w = Math.round((d.w ?? 2) * PPM);
      blit(ctx, spikeStrip(w), v.sx(d.x) - (w >> 1), v.sy(d.y));
      break;
    }
    case 'thornbush': {
      const sway = Math.round(Math.sin(time * 2 + d.x) * 0.8);
      blit(ctx, thornbush, v.sx(d.x) + sway, v.sy(d.y) + 1);
      break;
    }
    case 'rock': {
      if (h.state === 'gone') break;
      const shake = h.state === 'warning' ? Math.round(Math.sin(time * 60) * 1.5) : 0;
      blit(ctx, rock(Math.floor(h.y * 2) & 3), v.sx(h.x) + shake, v.sy(h.y));
      if (h.state === 'warning') warnMark(ctx, v.sx(h.x), Math.max(4, v.sy(h.y) + 18), time);
      break;
    }
    case 'branch': {
      if (h.state === 'gone') break;
      const shake = h.state === 'warning' ? Math.round(Math.sin(time * 50)) : 0;
      blit(ctx, fallingBranch, v.sx(h.x) + shake, v.sy(h.y), { rot: h.state === 'falling' ? Math.sin(h.y) * 0.15 : 0 });
      if (h.state === 'warning') warnMark(ctx, v.sx(h.x), Math.max(4, v.sy(h.y) + 14), time);
      break;
    }
    case 'swinglog': {
      const x0 = v.sx(d.x);
      const y0 = v.sy(d.y);
      const x1 = v.sx(h.x);
      const y1 = v.sy(h.y);
      const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / 4);
      for (let i = 0; i < n; i++) blit(ctx, chainLink, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n);
      rect(ctx, x0 - 3, y0 - 3, 7, 4, '#5a564e');
      blit(ctx, spikeBall, x1, y1, { rot: h.angle * 2 });
      break;
    }
    case 'crusher': {
      const w = Math.round((d.w ?? 2.6) * PPM);
      const shake = h.state === 'warn' ? Math.round(Math.sin(time * 70)) : 0;
      const sx = v.sx(h.x) + shake;
      const bottom = v.sy(h.y);
      const top = bottom - Math.round(CRUSHER_HEIGHT * PPM);
      // Chains up into the canopy
      for (let y = top - 3; y > -4; y -= 4) {
        blit(ctx, chainLink, sx - (w >> 2), y);
        blit(ctx, chainLink, sx + (w >> 2), y);
      }
      blit(ctx, crusher(w, h.state === 'warn' || h.state === 'slam'), sx, bottom);
      break;
    }
    case 'darttrap': {
      const glow = h.warn > 0.2 && Math.floor(time * 16) % 2 === 0;
      blit(ctx, dartStatue(glow || h.warn > 0.8), v.sx(d.x) + 4, v.sy(d.y));
      for (const dd of h.darts) blit(ctx, dart, v.sx(dd.x), v.sy(dd.y));
      break;
    }
    case 'barrels': {
      // The pile they roll off.
      const bx = v.sx(d.x);
      const by = v.sy(d.y);
      const wob = h.warn > 0 ? Math.round(Math.sin(time * 40) * h.warn) : 0;
      blit(ctx, barrel(0), bx + 6, by - 7);
      blit(ctx, barrel(2), bx + 14, by - 7);
      blit(ctx, barrel(1), bx + 10 + wob, by - 20);
      for (const b of h.barrels) blit(ctx, barrel(((Math.round((-b.rot * 4) / Math.PI) % 8) + 8) % 8), v.sx(b.x), v.sy(b.y));
      break;
    }
    case 'tnt': {
      const variant = d.variant ?? 'crate';
      const sx = v.sx(d.x);
      const sy = v.sy(d.y);
      if (h.state === 'idle' || h.state === 'lit') {
        const lit = h.state === 'lit' && Math.floor(h.timer * (6 + h.warn * 14)) % 2 === 0;
        const bump = h.state === 'lit' ? Math.round(Math.sin(time * 40) * h.warn) : 0;
        blit(ctx, tnt(variant, lit), sx + bump, sy);
        if (h.state === 'lit') {
          // Fuse sparks
          for (let i = 0; i < 3; i++) rect(ctx, sx + hash(i, Math.floor(time * 30)) * 6 - 3, sy - 19 - hash(i, Math.floor(time * 30), 3) * 5, 1, 1, i ? '#ffd23a' : '#ffffff');
        }
      } else if (h.state === 'boom') {
        blit(ctx, explosion(Math.min(2, Math.floor(h.timer / 0.085))), sx, sy - 8);
      }
      break;
    }
  }
}

function warnMark(ctx: Ctx, x: number, y: number, time: number) {
  if (Math.floor(time * 10) % 2) return;
  rect(ctx, x - 1, y, 3, 7, '#ffe24a');
  rect(ctx, x - 1, y + 9, 3, 3, '#ffe24a');
}
