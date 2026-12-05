import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, collection, getDocs } from 'firebase/firestore';

const OWNER = 'owner-uid';
const STRANGER = 'stranger-uid';
let env: RulesTestEnvironment;

const spray = (seasonId: string) => ({
  farmerId: 'f1',
  farmerName: 'Ram',
  village: 'Pune',
  plotId: 'p1',
  plotName: 'A',
  driverId: 'd1',
  driverName: 'Shyam',
  date: '2026-11-21',
  seasonId,
  plants: 430,
  guntha: 11.06,
  rate: 45,
  amount: 498,
  driverRate: 5,
  driverAmount: 55,
  water: 48,
  repeatDays: 7,
  medicine: '',
  note: '',
  status: 'planned',
  doneAt: null,
  doneBy: null,
});

const payment = (seasonId: string) => ({
  type: 'farmer-in',
  personId: 'f1',
  personName: 'Ram',
  date: '2026-11-21',
  seasonId,
  amount: 300,
  mode: 'cash',
  note: '',
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-spray-hisab-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

/** Seed an owner + open and closed seasons with rules disabled. */
async function seed(opts: { ownerActive?: boolean; setup?: boolean } = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    if (opts.setup !== false) {
      await setDoc(doc(db, 'settings/setup'), { done: true, ownerUid: OWNER });
      await setDoc(doc(db, 'users', OWNER), { name: 'Owner', username: 'owner', role: 'owner', lang: 'mr', active: opts.ownerActive ?? true });
    }
    await setDoc(doc(db, 'seasons/open'), { name: '2026-27', start: '2026-06-01', end: null, status: 'open' });
    await setDoc(doc(db, 'seasons/closed'), { name: '2025-26', start: '2025-06-01', end: '2026-05-31', status: 'closed' });
    await setDoc(doc(db, 'sprays/old'), spray('closed'));
    await setDoc(doc(db, 'payments/oldpay'), payment('closed'));
    await setDoc(doc(db, 'sprays/cur'), spray('open'));
    await setDoc(doc(db, 'farmers/f1'), { name: 'Ram', village: 'Pune' });
    await setDoc(doc(db, 'settings/rates'), { rate: 45 });
  });
}

describe('owner', () => {
  it('can read and write everything', async () => {
    await seed();
    const db = env.authenticatedContext(OWNER).firestore();
    await assertSucceeds(getDoc(doc(db, 'farmers/f1')));
    await assertSucceeds(getDocs(collection(db, 'sprays')));
    await assertSucceeds(setDoc(doc(db, 'farmers/f2'), { name: 'Sita', village: 'Nashik' }));
    await assertSucceeds(setDoc(doc(db, 'plots/p2'), { farmerId: 'f2', name: 'B' }));
    await assertSucceeds(setDoc(doc(db, 'drivers/d2'), { name: 'Raju' }));
    await assertSucceeds(setDoc(doc(db, 'sprays/new'), spray('open')));
    await assertSucceeds(updateDoc(doc(db, 'sprays/cur'), { status: 'done' }));
    await assertSucceeds(setDoc(doc(db, 'payments/p'), payment('open')));
    await assertSucceeds(setDoc(doc(db, 'settings/rates'), { rate: 50 }, { merge: true }));
    await assertSucceeds(deleteDoc(doc(db, 'sprays/cur')));
  });

  it('cannot write invalid amounts', async () => {
    await seed();
    const db = env.authenticatedContext(OWNER).firestore();
    await assertFails(setDoc(doc(db, 'sprays/bad'), { ...spray('open'), amount: -5 }));
    await assertFails(setDoc(doc(db, 'payments/bad'), { ...payment('open'), amount: 'x' }));
  });

  it('cannot change own role or active flag', async () => {
    await seed();
    const db = env.authenticatedContext(OWNER).firestore();
    await assertFails(updateDoc(doc(db, 'users', OWNER), { active: false }));
    await assertFails(updateDoc(doc(db, 'users', OWNER), { role: 'farmer' }));
    await assertSucceeds(updateDoc(doc(db, 'users', OWNER), { lang: 'en' }));
  });
});

describe('closed season is read-only', () => {
  it('blocks create / update / delete of sprays and payments in a closed season', async () => {
    await seed();
    const db = env.authenticatedContext(OWNER).firestore();
    await assertSucceeds(getDoc(doc(db, 'sprays/old')));
    await assertFails(setDoc(doc(db, 'sprays/x'), spray('closed')));
    await assertFails(updateDoc(doc(db, 'sprays/old'), { amount: 1 }));
    await assertFails(deleteDoc(doc(db, 'sprays/old')));
    await assertFails(updateDoc(doc(db, 'payments/oldpay'), { amount: 1 }));
    await assertFails(deleteDoc(doc(db, 'payments/oldpay')));
    // moving an open-season spray into the closed season is also blocked
    await assertFails(updateDoc(doc(db, 'sprays/cur'), { seasonId: 'closed' }));
  });

  it('a closed season cannot be reopened', async () => {
    await seed();
    const db = env.authenticatedContext(OWNER).firestore();
    await assertFails(updateDoc(doc(db, 'seasons/closed'), { status: 'open' }));
    await assertSucceeds(updateDoc(doc(db, 'seasons/open'), { status: 'closed', end: '2026-12-01' }));
  });
});

describe('everyone else', () => {
  it('signed-out users cannot read data (only settings/setup)', async () => {
    await seed();
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'farmers/f1')));
    await assertFails(getDoc(doc(db, 'sprays/cur')));
    await assertFails(getDoc(doc(db, 'settings/rates')));
    await assertSucceeds(getDoc(doc(db, 'settings/setup')));
  });

  it('a signed-in stranger (no owner profile) gets no access', async () => {
    await seed();
    const db = env.authenticatedContext(STRANGER).firestore();
    await assertFails(getDoc(doc(db, 'farmers/f1')));
    await assertFails(getDocs(collection(db, 'sprays')));
    await assertFails(setDoc(doc(db, 'farmers/x'), { name: 'Hack' }));
    await assertFails(setDoc(doc(db, 'users', STRANGER), { role: 'owner', active: true }));
  });

  it('an inactive owner gets no access', async () => {
    await seed({ ownerActive: false });
    const db = env.authenticatedContext(OWNER).firestore();
    await assertFails(getDoc(doc(db, 'farmers/f1')));
    await assertFails(setDoc(doc(db, 'farmers/x'), { name: 'X' }));
  });
});

describe('one-time setup', () => {
  const setupBatch = (uid: string) => {
    const db = env.authenticatedContext(uid).firestore();
    const b = writeBatch(db);
    b.set(doc(db, 'users', uid), { name: 'O', username: 'o', role: 'owner', lang: 'mr', active: true });
    b.set(doc(db, 'settings/app'), { ownerUid: uid, businessName: 'B', ownerMobile: '', upiId: '' });
    b.set(doc(db, 'settings/setup'), { done: true, ownerUid: uid });
    b.set(doc(db, 'settings/rates'), { rate: 45 });
    return b.commit();
  };

  it('works when setup is not done', async () => {
    await seed({ setup: false });
    await assertSucceeds(setupBatch('first-owner'));
  });

  it('is locked once setup is done', async () => {
    await seed();
    await assertFails(setupBatch(STRANGER));
  });
});

describe('users added by the admin', () => {
  const STAFF = 'staff-uid';
  const profile = { name: 'Staff', username: 'staff', role: 'owner', lang: 'mr', active: true };
  const seedStaff = () =>
    env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'users', STAFF), profile));

  it('the admin (setup owner) can add a login and switch it off / on', async () => {
    await seed();
    const db = env.authenticatedContext(OWNER).firestore();
    await assertSucceeds(setDoc(doc(db, 'users', STAFF), profile));
    await assertSucceeds(updateDoc(doc(db, 'users', STAFF), { active: false }));
    await assertSucceeds(updateDoc(doc(db, 'users', STAFF), { active: true, name: 'Staff 2' }));
    await assertFails(updateDoc(doc(db, 'users', STAFF), { role: 'admin' }));
    await assertFails(deleteDoc(doc(db, 'users', STAFF)));
  });

  it('a new user can work with data but cannot manage users', async () => {
    await seed();
    await seedStaff();
    const db = env.authenticatedContext(STAFF).firestore();
    await assertSucceeds(setDoc(doc(db, 'farmers/f9'), { name: 'Sita', village: 'Nashik' }));
    await assertSucceeds(setDoc(doc(db, 'sprays/s9'), spray('open')));
    await assertFails(setDoc(doc(db, 'users', 'another'), { ...profile, username: 'another' }));
    await assertFails(updateDoc(doc(db, 'users', OWNER), { active: false }));
    await assertFails(updateDoc(doc(db, 'users', STAFF), { active: true, role: 'owner', name: 'x', lang: 'en', username: 'y' }));
    await assertSucceeds(updateDoc(doc(db, 'users', STAFF), { lang: 'en' }));
  });

  it('a switched-off user gets no access', async () => {
    await seed();
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'users', STAFF), { ...profile, active: false }));
    const db = env.authenticatedContext(STAFF).firestore();
    await assertFails(getDoc(doc(db, 'farmers/f1')));
  });

  it('nobody can sign themselves up (create their own profile) after setup', async () => {
    await seed();
    const db = env.authenticatedContext(STRANGER).firestore();
    await assertFails(setDoc(doc(db, 'users', STRANGER), { ...profile, username: 'stranger' }));
  });
});

describe('logins/{username} (recovery email lookup)', () => {
  it('anyone can read one username, nobody can list them', async () => {
    await seed();
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'logins/owner'), { uid: OWNER, email: 'o@gmail.com' }));
    const db = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'logins/owner')));
    await assertFails(getDocs(collection(db, 'logins')));
  });

  it('only the owner of that username can write it', async () => {
    await seed();
    const own = env.authenticatedContext(OWNER).firestore();
    await assertSucceeds(setDoc(doc(own, 'logins/owner'), { uid: OWNER, email: 'o@gmail.com' }));
    await assertFails(setDoc(doc(own, 'logins/someoneelse'), { uid: OWNER, email: 'o@gmail.com' }));
    await assertFails(setDoc(doc(own, 'logins/owner'), { uid: OWNER, email: 'not-an-email' }));
    const stranger = env.authenticatedContext(STRANGER).firestore();
    await assertFails(setDoc(doc(stranger, 'logins/owner'), { uid: STRANGER, email: 'evil@gmail.com' }));
  });
});

describe('deleting farmers and drivers', () => {
  const STAFF = 'staff-uid';
  it('only the admin can delete; other users can still add and edit', async () => {
    await seed();
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', STAFF), { name: 'S', username: 'staff', role: 'owner', lang: 'mr', active: true });
      await setDoc(doc(ctx.firestore(), 'drivers/d1'), { name: 'Raju' });
    });
    const staff = env.authenticatedContext(STAFF).firestore();
    await assertSucceeds(updateDoc(doc(staff, 'farmers/f1'), { village: 'Satara' }));
    await assertSucceeds(setDoc(doc(staff, 'drivers/d2'), { name: 'Sham' }));
    await assertFails(deleteDoc(doc(staff, 'farmers/f1')));
    await assertFails(deleteDoc(doc(staff, 'drivers/d1')));
    const admin = env.authenticatedContext(OWNER).firestore();
    await assertSucceeds(deleteDoc(doc(admin, 'farmers/f1')));
    await assertSucceeds(deleteDoc(doc(admin, 'drivers/d1')));
  });
});

describe('settings', () => {
  it('every user can read settings; only the admin can change them', async () => {
    await seed();
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'users', 'staff-uid'), { name: 'S', username: 'staff', role: 'owner', lang: 'mr', active: true }),
    );
    const staff = env.authenticatedContext('staff-uid').firestore();
    await assertSucceeds(getDoc(doc(staff, 'settings/rates')));
    await assertFails(setDoc(doc(staff, 'settings/rates'), { rate: 1 }, { merge: true }));
    await assertFails(setDoc(doc(staff, 'settings/app'), { upiId: 'evil@upi' }, { merge: true }));
    const admin = env.authenticatedContext(OWNER).firestore();
    await assertSucceeds(setDoc(doc(admin, 'settings/rates'), { rate: 50 }, { merge: true }));
  });
});

describe('extra admins (admin: true)', () => {
  const ADM2 = 'admin2-uid';
  const USER = 'user-uid';
  const p = (username: string, admin = false) => ({ name: username, username, role: 'owner', lang: 'mr', active: true, admin });

  it('an admin can create a user as admin or as normal user', async () => {
    await seed();
    const db = env.authenticatedContext(OWNER).firestore();
    await assertSucceeds(setDoc(doc(db, 'users', ADM2), p('adm2', true)));
    await assertSucceeds(setDoc(doc(db, 'users', USER), p('usr', false)));
  });

  it('an extra admin has admin rights, but cannot touch the main admin', async () => {
    await seed();
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', ADM2), p('adm2', true));
      await setDoc(doc(ctx.firestore(), 'users', USER), p('usr'));
    });
    const db = env.authenticatedContext(ADM2).firestore();
    await assertSucceeds(setDoc(doc(db, 'settings/rates'), { rate: 47 }, { merge: true }));
    await assertSucceeds(deleteDoc(doc(db, 'farmers/f1')));
    await assertSucceeds(updateDoc(doc(db, 'users', USER), { admin: true }));
    await assertFails(updateDoc(doc(db, 'users', OWNER), { active: false }));
    await assertFails(updateDoc(doc(db, 'users', OWNER), { admin: false }));
  });

  it('a normal user cannot make themselves (or anyone) admin', async () => {
    await seed();
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'users', USER), p('usr')));
    const db = env.authenticatedContext(USER).firestore();
    await assertFails(updateDoc(doc(db, 'users', USER), { admin: true }));
    await assertFails(setDoc(doc(db, 'settings/rates'), { rate: 1 }, { merge: true }));
  });
});
