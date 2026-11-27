import { onDisconnect, onValue, ref, update } from 'firebase/database';
import { firebase } from './firebase';

export type ConnectionState = 'connecting' | 'online' | 'offline';

/**
 * Presence for one player in one room. Whenever the connection (re)establishes, it re-arms
 * onDisconnect handlers (so the server marks us disconnected and drops our inputs if the tab
 * closes or the network goes) and marks us connected again. Firebase reconnects by itself;
 * this keeps our presence right across those reconnects. Returns a cleanup function.
 */
export function attachPresence(code: string, uid: string, onState: (s: ConnectionState) => void) {
  const { db } = firebase();
  const me = ref(db, `rooms/${code}/players/${uid}`);
  const myInputs = ref(db, `rooms/${code}/inputs/${uid}`);
  let seenOnline = false;
  const off = onValue(ref(db, '.info/connected'), (snap) => {
    if (snap.val() === true) {
      seenOnline = true;
      onState('online');
      void onDisconnect(me)
        .update({ connected: false })
        .then(() => onDisconnect(myInputs).remove())
        .then(() => update(me, { connected: true }))
        // Fails once we're no longer in the room (left or removed): nothing to keep alive.
        .catch(() => {});
    } else {
      onState(seenOnline ? 'offline' : 'connecting');
    }
  });
  return () => {
    off();
    void onDisconnect(me).cancel().catch(() => {});
    void onDisconnect(myInputs).cancel().catch(() => {});
  };
}
