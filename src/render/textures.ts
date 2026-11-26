import * as THREE from 'three';
import { createRng } from '../game/math';

/** Procedurally painted canvas textures (no image assets needed). Cached per name. */
const cache = new Map<string, THREE.Texture>();

function makeCanvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!] as const;
}

function finish(canvas: HTMLCanvasElement, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function speckle(ctx: CanvasRenderingContext2D, size: number, count: number, colors: string[], rMin: number, rMax: number, seed: number) {
  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = rng.pick(colors);
    ctx.globalAlpha = rng.range(0.25, 0.9);
    const x = rng.next() * size;
    const y = rng.next() * size;
    const r = rng.range(rMin, rMax);
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, r, r * rng.range(0.6, 1), rng.next() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

const painters: Record<string, () => THREE.Texture> = {
  dirt() {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(0, 0, 256, 256);
    speckle(ctx, 256, 500, ['#5a3d26', '#7d5938', '#4b321f', '#8a6542'], 2, 9, 1);
    speckle(ctx, 256, 40, ['#9b8b78', '#7f7366', '#a89a86'], 3, 7, 2);
    // Roots
    const rng = createRng(3);
    ctx.strokeStyle = '#3b2716';
    ctx.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      ctx.lineWidth = rng.range(1.5, 4);
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      let x = rng.next() * 256;
      let y = rng.next() * 256;
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += rng.range(-20, 20);
        y += rng.range(5, 25);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return finish(c);
  },
  moss() {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#5aa83a';
    ctx.fillRect(0, 0, 256, 256);
    speckle(ctx, 256, 900, ['#4c9a30', '#6dbf45', '#3f8a2a', '#7fd056', '#5fb03c'], 2, 7, 4);
    speckle(ctx, 256, 60, ['#a6e070', '#c9f08a'], 1, 3, 5);
    return finish(c);
  },
  stone() {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#5e6a6c';
    ctx.fillRect(0, 0, 256, 256);
    const rng = createRng(6);
    const rows = 4;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? 32 : 0;
      for (let col = -1; col < 4; col++) {
        const x = col * 64 + off;
        const shade = rng.range(-14, 14);
        ctx.fillStyle = `rgb(${120 + shade},${130 + shade},${128 + shade})`;
        ctx.fillRect(x + 3, r * rh + 3, 58, rh - 6);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + 3, r * rh + 3, 58, 5);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(x + 3, r * rh + rh - 9, 58, 6);
      }
    }
    speckle(ctx, 256, 260, ['#4f5a5b', '#7a8584', '#6b7574'], 1, 4, 7);
    speckle(ctx, 256, 70, ['#5f9a3a', '#4c8a2f', '#78b04a'], 3, 10, 8);
    return finish(c);
  },
  ruin() {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#8a8466';
    ctx.fillRect(0, 0, 256, 256);
    const rng = createRng(9);
    for (let r = 0; r < 3; r++) {
      const off = r % 2 ? 43 : 0;
      for (let col = -1; col < 3; col++) {
        const x = col * 86 + off;
        const shade = rng.range(-12, 12);
        ctx.fillStyle = `rgb(${160 + shade},${150 + shade},${118 + shade})`;
        ctx.fillRect(x + 3, r * 85 + 3, 80, 79);
        // Carved glyph
        if (rng.chance(0.4)) {
          ctx.strokeStyle = 'rgba(60,50,30,0.45)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x + 43, r * 85 + 43, 16, 0, Math.PI * 2);
          ctx.moveTo(x + 43, r * 85 + 27);
          ctx.lineTo(x + 43, r * 85 + 59);
          ctx.stroke();
        }
      }
    }
    speckle(ctx, 256, 240, ['#6f6a52', '#a39b7c', '#7c765c'], 1, 4, 10);
    speckle(ctx, 256, 110, ['#5f9a3a', '#4c8a2f', '#78b04a'], 3, 12, 11);
    return finish(c);
  },
  planks() {
    const [c, ctx] = makeCanvas(256);
    const rng = createRng(12);
    const n = 4;
    for (let i = 0; i < n; i++) {
      const shade = rng.range(-15, 15);
      ctx.fillStyle = `rgb(${150 + shade},${100 + shade},${58 + shade})`;
      ctx.fillRect(0, (i * 256) / n, 256, 256 / n);
      ctx.strokeStyle = 'rgba(70,40,20,0.35)';
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 6; k++) {
        ctx.beginPath();
        const y = (i * 256) / n + rng.range(6, 58);
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(80, y + rng.range(-4, 4), 170, y + rng.range(-4, 4), 256, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(40,20,10,0.6)';
      ctx.fillRect(0, (i * 256) / n, 256, 3);
      // Nails
      ctx.fillStyle = '#3a3a3a';
      ctx.beginPath();
      ctx.arc(14, (i * 256) / n + 32, 3, 0, Math.PI * 2);
      ctx.arc(242, (i * 256) / n + 32, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    return finish(c);
  },
  bark() {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#6a4a33';
    ctx.fillRect(0, 0, 256, 256);
    const rng = createRng(13);
    for (let i = 0; i < 70; i++) {
      ctx.strokeStyle = rng.pick(['#4e3423', '#7c5a40', '#5b3f2b', '#8a6a4e']);
      ctx.lineWidth = rng.range(2, 6);
      ctx.globalAlpha = 0.7;
      const x = rng.next() * 256;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + rng.range(-12, 12), 85, x + rng.range(-12, 12), 170, x, 256);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    speckle(ctx, 256, 50, ['#5f9a3a', '#4c8a2f'], 3, 9, 14);
    return finish(c);
  },
};

export function getTexture(name: keyof typeof painters) {
  let tex = cache.get(name);
  if (!tex) {
    tex = painters[name]();
    cache.set(name, tex);
  }
  return tex;
}

/** Soft round sprite used by particles and glows. */
export function getGlowTexture() {
  let tex = cache.get('glow');
  if (!tex) {
    const [c, ctx] = makeCanvas(64);
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    tex = finish(c);
    cache.set('glow', tex);
  }
  return tex;
}

/** Soft blob shadow used under characters. */
export function getShadowTexture() {
  let tex = cache.get('shadow');
  if (!tex) {
    const [c, ctx] = makeCanvas(64);
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.25)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    tex = finish(c, false);
    cache.set('shadow', tex);
  }
  return tex;
}
