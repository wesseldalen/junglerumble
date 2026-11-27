import { useFrame } from '@react-three/fiber';
import { useEffect, useState } from 'react';

/**
 * Block meshes for streamed-in platforms are built a few per frame (within a small time
 * budget) instead of all at once, so extending the endless level never causes a hitch. New
 * pieces are generated well off-screen, so they are always ready before they come into view.
 */
const jobs: (() => void)[] = [];

export function runBuildQueue(budgetMs = 5) {
  const start = performance.now();
  // Always make progress, even if a single job is over budget.
  do {
    const job = jobs.shift();
    if (!job) return;
    job();
  } while (performance.now() - start < budgetMs);
}

/** Drives the queue; mount once wherever block meshes are built. */
export function BuildQueueRunner() {
  useFrame(() => runBuildQueue());
  return null;
}

/**
 * Returns the cached value if `lookup` has it; otherwise queues `build` (which must store its
 * result so `lookup` finds it) and re-renders when it is done.
 */
export function useQueuedBuild<T>(lookup: () => T | undefined, build: () => void): T | null {
  const [, done] = useState(0);
  const cached = lookup();
  const missing = cached === undefined;
  useEffect(() => {
    if (!missing) return;
    let alive = true;
    jobs.push(() => {
      if (lookup() === undefined) build();
      if (alive) done((n) => n + 1);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing]);
  return cached ?? null;
}
