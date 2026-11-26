import { describe, expect, it } from 'vitest';
import { createJungleLevel } from '../../game/level/jungleLevel';
import { buildDecorChunk, chunkStarts } from './decor';

describe('near scenery', () => {
  it('builds every chunk quickly enough to stream one per frame', () => {
    const level = createJungleLevel();
    let worst = 0;
    let tris = 0;
    for (const x0 of chunkStarts(level)) {
      const t0 = performance.now();
      const c = buildDecorChunk(level, x0, 1);
      worst = Math.max(worst, performance.now() - t0);
      for (const m of c.meshes) tris += m.geo.attributes.position.count / 3;
    }
    console.log(`worst chunk ${worst.toFixed(0)} ms, total ${Math.round(tris / 1000)}k triangles`);
    expect(worst).toBeLessThan(400);
    expect(tris).toBeLessThan(3_000_000);
  });
});
