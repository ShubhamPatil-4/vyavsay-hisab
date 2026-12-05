#!/usr/bin/env node
/**
 * Reset the owner's forgotten password (runs on your own computer — no Cloud Functions, free plan).
 *
 *   node scripts/reset-password.mjs <username> <newPassword>
 *
 * Needs a Firebase service-account key:
 *   Firebase console → Project settings → Service accounts → "Generate new private key".
 *   Save it as scripts/service-account.key.json  (git-ignored — NEVER commit or share it)
 *   or point GOOGLE_APPLICATION_CREDENTIALS at it.
 *
 * Against the local emulator instead:  set FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 (no key needed).
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const EMAIL_DOMAIN = 'sprayhisab.app';
const [, , username, newPassword] = process.argv;

if (!username || !newPassword) {
  console.error('Usage: node scripts/reset-password.mjs <username> <newPassword>');
  process.exit(1);
}
if (!/^[a-z0-9._-]{3,30}$/.test(username.toLowerCase())) {
  console.error('Username must be 3–30 characters: small letters, numbers, . _ -');
  process.exit(1);
}
if (newPassword.length < 6) {
  console.error('Password must be at least 6 characters.');
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const keyFile = join(here, 'service-account.key.json');
const emulator = !!process.env.FIREBASE_AUTH_EMULATOR_HOST;

let app;
if (emulator) {
  app = initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-spray-hisab' });
} else if (existsSync(keyFile)) {
  app = initializeApp({ credential: cert(JSON.parse(readFileSync(keyFile, 'utf8'))) });
} else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  app = initializeApp({ credential: applicationDefault() });
} else {
  console.error(`Service-account key not found. Save it as ${keyFile} (see comments at top of this file).`);
  process.exit(1);
}

const uname = username.trim().toLowerCase();
const email = `${uname}@${EMAIL_DOMAIN}`;
try {
  const auth = getAuth(app);
  // A user who added a recovery email has been moved to that email — find them through logins/{username}.
  let user = await auth.getUserByEmail(email).catch(() => null);
  if (!user) {
    const login = await getFirestore(app).doc(`logins/${uname}`).get().catch(() => null);
    const uid = login?.exists ? login.data().uid : null;
    if (!uid) throw Object.assign(new Error('not found'), { code: 'auth/user-not-found' });
    user = await auth.getUser(uid);
  }
  await auth.updateUser(user.uid, { password: newPassword });
  console.log(`Password updated for "${username}"${emulator ? ' (emulator)' : ''}.`);
} catch (e) {
  console.error(e.code === 'auth/user-not-found' ? `No account with username "${username}".` : e.message);
  process.exit(1);
}
