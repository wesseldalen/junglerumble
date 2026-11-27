import { initializeApp, type FirebaseApp } from 'firebase/app';
import { browserSessionPersistence, connectAuthEmulator, initializeAuth, type Auth } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, type Database } from 'firebase/database';

/**
 * Firebase initialisation. The web config comes from VITE_FIREBASE_* environment variables
 * (public client identifiers; access is governed by database.rules.json). In development, or
 * with VITE_FIREBASE_EMULATORS=true, everything talks to the local Emulator Suite instead.
 */
const env = import.meta.env;

export const usingEmulators = env.VITE_FIREBASE_EMULATORS === 'true' || (env.DEV && !env.VITE_FIREBASE_API_KEY);

/** Whether online multiplayer can work in this build at all. */
export const multiplayerAvailable = usingEmulators || !!(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_DATABASE_URL);

const DEMO_PROJECT = 'demo-junglerumble';

let services: { app: FirebaseApp; auth: Auth; db: Database } | null = null;

export function firebase() {
  if (services) return services;
  // Emulators are reached on the same host that served the page, so phones on the LAN work too.
  const host = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1';
  const app = initializeApp(
    usingEmulators
      ? { apiKey: 'demo-key', projectId: DEMO_PROJECT, appId: 'demo', databaseURL: `http://${host}:9000?ns=${DEMO_PROJECT}` }
      : {
          apiKey: env.VITE_FIREBASE_API_KEY,
          authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
          databaseURL: env.VITE_FIREBASE_DATABASE_URL,
          projectId: env.VITE_FIREBASE_PROJECT_ID,
          appId: env.VITE_FIREBASE_APP_ID,
        },
  );
  // Session persistence: a refresh keeps you the same player, while every tab is its own
  // player (so two tabs can play against each other).
  const auth = initializeAuth(app, { persistence: browserSessionPersistence });
  const db = getDatabase(app);
  if (usingEmulators) {
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectDatabaseEmulator(db, host, 9000);
  }
  services = { app, auth, db };
  return services;
}
