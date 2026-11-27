import { useFrame } from '@react-three/fiber';
import { useState } from 'react';
import type { GameSimulation } from '../../game/GameSimulation';

/** Re-renders the caller whenever the endless world streams pieces in or out. */
export function useWorldVersion(sim: GameSimulation) {
  const [version, setVersion] = useState(sim.worldVersion);
  useFrame(() => {
    if (sim.worldVersion !== version) setVersion(sim.worldVersion);
  });
  return version;
}
