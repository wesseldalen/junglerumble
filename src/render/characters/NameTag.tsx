import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

/**
 * A runner's name floating above them: crisp pixel text on a dark pill, drawn to a canvas once
 * and shown as a sprite that follows `source` every frame.
 */
export function NameTag({ name, color, source }: { name: string; color: string; source: () => { x: number; y: number; alive: boolean; lift?: number } | null }) {
  const sprite = useRef<THREE.Sprite>(null!);
  const { material, aspect } = useMemo(() => {
    const scale = 4;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const font = `600 ${11 * scale}px "Space Grotesk", system-ui, sans-serif`;
    ctx.font = font;
    // Dot, gap, text and both rounded ends (with slack in case the web font isn't loaded yet).
    const w = Math.ceil(ctx.measureText(name).width * 1.08) + 26 * scale;
    const h = 18 * scale;
    canvas.width = w;
    canvas.height = h;
    ctx.font = font;
    ctx.fillStyle = 'rgba(16, 20, 18, 0.72)';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(h / 2, h / 2, 3 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbf8f0';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, h / 2 + 6 * scale, h / 2 + scale * 0.5);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    return { material: new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }), aspect: w / h };
  }, [name, color]);
  useEffect(() => () => {
    material.map?.dispose();
    material.dispose();
  }, [material]);
  useFrame(() => {
    const s = source();
    const sp = sprite.current;
    sp.visible = !!s;
    if (!s) return;
    sp.position.set(s.x, s.y + 2.05 + (s.lift ?? 0), 1);
    material.opacity = s.alive ? 1 : 0.45;
  });
  const height = 0.42;
  return <sprite ref={sprite} material={material} scale={[height * aspect, height, 1]} renderOrder={20} />;
}
