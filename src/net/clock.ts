import { onValue, ref } from 'firebase/database';
import { firebase } from './firebase';

/**
 * Shared clock: Firebase reports how far this device's clock is off the server's, so every
 * client can agree on "now" (countdowns, round start, snapshot timing).
 */
let offset = 0;
let unsubscribe: (() => void) | null = null;

export function startServerClock() {
  if (unsubscribe) return;
  unsubscribe = onValue(ref(firebase().db, '.info/serverTimeOffset'), (s) => {
    offset = (s.val() as number) ?? 0;
  });
}

/** Current server time in ms. */
export function serverNow() {
  return Date.now() + offset;
}
