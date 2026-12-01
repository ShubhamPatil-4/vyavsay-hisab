import { EnvironmentProviders } from '@angular/core';
import { initializeApp, provideFirebaseApp, getApp } from '@angular/fire/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  initializeAuth,
  provideAuth,
} from '@angular/fire/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  provideFirestore,
} from '@angular/fire/firestore';
import { environment } from '../../environments/environment';

export const EMULATOR_HOST = '127.0.0.1';

/** Firebase App + Auth (local persistence) + Firestore (offline cache, multi-tab). */
export function provideFirebase(): EnvironmentProviders[] {
  return [
    provideFirebaseApp(() => initializeApp(environment.firebase)),
    provideAuth(() => {
      const auth = initializeAuth(getApp(), {
        persistence: browserLocalPersistence,
      });
      if (environment.useEmulators) {
        connectAuthEmulator(auth, `http://${EMULATOR_HOST}:9099`, { disableWarnings: true });
      }
      return auth;
    }),
    provideFirestore(() => {
      const db = initializeFirestore(getApp(), {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      });
      if (environment.useEmulators) {
        connectFirestoreEmulator(db, EMULATOR_HOST, 8080);
      }
      return db;
    }),
  ];
}
