import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import { firebase } from './firebase';

/** Signs the player in anonymously (once per tab session) and returns their uid. */
export async function ensureSignedIn(): Promise<string> {
  const { auth } = firebase();
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser.uid;
  const cred = await signInAnonymously(auth);
  return cred.user.uid;
}

export function onUserChanged(cb: (user: User | null) => void) {
  return onAuthStateChanged(firebase().auth, cb);
}
