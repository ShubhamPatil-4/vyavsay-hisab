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
