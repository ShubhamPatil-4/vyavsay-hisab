import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import {
  AggregateField,
  DocumentData,
  Firestore,
  Query,
  QueryConstraint,
  QueryDocumentSnapshot,
  collection,
  count,
  deleteDoc,
  doc,
  getAggregateFromServer,
  getDoc,
  getDocs,
  limit as fbLimit,
  orderBy as fbOrderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  sum,
  updateDoc,
  where as fbWhere,
  writeBatch,
} from '@angular/fire/firestore';
import { Doc } from './models';

export type ColName = 'users' | 'logins' | 'farmers' | 'drivers' | 'plots' | 'sprays' | 'payments' | 'seasons' | 'settings';

// ---------- Query description (translated to Firestore constraints) ----------
export type Op = '==' | '<' | '<=' | '>' | '>=';
export type Cond =
  | { k: 'where'; f: string; op: Op; v: unknown }
  | { k: 'order'; f: string; dir: 'asc' | 'desc' }
  | { k: 'limit'; n: number };

export const where = (f: string, op: Op, v: unknown): Cond => ({ k: 'where', f, op, v });
export const orderBy = (f: string, dir: 'asc' | 'desc' = 'asc'): Cond => ({ k: 'order', f, dir });
export const limit = (n: number): Cond => ({ k: 'limit', n });

export interface QuerySpec {
  col: ColName;
  cs: Cond[];
}

/** Opaque pagination cursor (the last Firestore snapshot of the previous page). */
export type Cursor = unknown;

export interface Page<T> {
  rows: Doc<T>[];
  last: Cursor | null;
  hasMore: boolean;
}

export const PAGE_SIZE = 30;

/** Result of a write: 'saved' when the server acknowledged it, 'queued' when it is waiting offline. */
export type WriteResult = 'saved' | 'queued';

export interface Batch {
  set(col: ColName, id: string, data: object): void;
  update(col: ColName, id: string, data: object): void;
  delete(col: ColName, id: string): void;
}

/**
 * The only place that talks to Firestore.
 * Modular Firestore API, every call inside an injection context (AngularFire requirement).
 * Every write is audit-stamped (createdAt/updatedAt/createdBy/updatedBy/business).
 */
@Injectable({ providedIn: 'root' })
export class DbService {
  readonly fs = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);

  run<T>(fn: () => T): T {
    return runInInjectionContext(this.injector, fn);
  }

  get uid(): string {
    return this.auth.currentUser?.uid ?? '';
  }

  /** Server timestamp. */
  now(): unknown {
    return serverTimestamp();
  }

  newId(name: ColName): string {
    return this.run(() => doc(collection(this.fs, name)).id);
  }

  q(col: ColName, ...cs: Cond[]): QuerySpec {
    return { col, cs };
  }

  private toFb(spec: QuerySpec, extra: QueryConstraint[] = []): Query<DocumentData> {
    const cs: QueryConstraint[] = spec.cs.map((c) =>
      c.k === 'where' ? fbWhere(c.f, c.op, c.v) : c.k === 'order' ? fbOrderBy(c.f, c.dir) : fbLimit(c.n),
    );
    return this.run(() => query(collection(this.fs, spec.col), ...cs, ...extra));
  }

  stampCreate<T extends object>(data: T): T & Record<string, unknown> {
    const now = this.now();
    return { ...data, business: 'spray', createdAt: now, updatedAt: now, createdBy: this.uid, updatedBy: this.uid };
  }

  stampUpdate<T extends object>(data: T): T & Record<string, unknown> {
    return { ...data, updatedAt: this.now(), updatedBy: this.uid };
  }

  async get<T>(name: ColName, id: string): Promise<Doc<T> | null> {
    const snap = await this.run(() => getDoc(doc(this.fs, name, id)));
    return snap.exists() ? ({ id: snap.id, ...(snap.data() as T) } as Doc<T>) : null;
  }

  async list<T>(spec: QuerySpec): Promise<Doc<T>[]> {
    const snap = await this.run(() => getDocs(this.toFb(spec)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }) as Doc<T>);
  }

  /** Cursor pagination: fetches pageSize+1 to know if more rows exist. */
  async page<T>(col: ColName, cs: Cond[], after: Cursor | null = null, pageSize = PAGE_SIZE): Promise<Page<T>> {
    const extra: QueryConstraint[] = [];
    if (after) extra.push(startAfter(after as QueryDocumentSnapshot<DocumentData>));
    extra.push(fbLimit(pageSize + 1));
    const snap = await this.run(() => getDocs(this.toFb({ col, cs }, extra)));
    const docs = snap.docs.slice(0, pageSize);
    return {
      rows: docs.map((d) => ({ id: d.id, ...(d.data() as T) }) as Doc<T>),
      last: docs.length ? docs[docs.length - 1] : null,
      hasMore: snap.docs.length > pageSize,
    };
  }

  /**
   * Server-side aggregation: count + sum of the given numeric fields. Costs ~1 read per 1000 matches.
   * One aggregation request per summed field (run in parallel): a request that sums several fields
   * needs one composite index holding ALL of them, while one field per request is covered by the
   * simple (filters…, field) indexes in firestore.indexes.json.
   */
  async sums<K extends string>(spec: QuerySpec, fields: readonly K[]): Promise<Record<K | 'count', number>> {
    const one = async (key: string, field: AggregateField<number>): Promise<[string, number]> => {
      const snap = await this.run(() => getAggregateFromServer(this.toFb(spec), { [key]: field }));
      return [key, Number((snap.data() as Record<string, number | null>)[key] ?? 0)];
    };
    const parts = await Promise.all([
      one('count', this.run(() => count())),
      ...fields.map((f) => one(f, this.run(() => sum(f)))),
    ]);
    return Object.fromEntries(parts) as Record<K | 'count', number>;
  }

  /** Resolves 'queued' if the server did not acknowledge within a short time (offline) — Firestore syncs later. */
  private settle(p: Promise<unknown>): Promise<WriteResult> {
    return Promise.race([
      p.then(() => 'saved' as const),
      new Promise<WriteResult>((res) => setTimeout(() => res('queued'), navigator.onLine ? 15000 : 1500)),
    ]);
  }

  create(name: ColName, data: object, id = this.newId(name)): Promise<WriteResult> & { id: string } {
    const stamped = this.stampCreate(data);
    const p = this.settle(this.run(() => setDoc(doc(this.fs, name, id), stamped))) as Promise<WriteResult> & { id: string };
    p.id = id;
    return p;
  }

  async update(name: ColName, id: string, data: object): Promise<WriteResult> {
    const stamped = this.stampUpdate(data);
    return this.settle(this.run(() => updateDoc(doc(this.fs, name, id), stamped as DocumentData)));
  }

  /** setDoc with merge — used for settings docs. */
  async merge(name: ColName, id: string, data: object): Promise<WriteResult> {
    const stamped = this.stampUpdate(data);
    return this.settle(this.run(() => setDoc(doc(this.fs, name, id), stamped, { merge: true })));
  }

  async remove(name: ColName, id: string): Promise<WriteResult> {
    return this.settle(this.run(() => deleteDoc(doc(this.fs, name, id))));
  }

  private batch(fill: (b: Batch) => void) {
    const b = this.run(() => writeBatch(this.fs));
    fill({
      set: (c, id, d) => b.set(this.run(() => doc(this.fs, c, id)), d),
      update: (c, id, d) => b.update(this.run(() => doc(this.fs, c, id)), d as DocumentData),
      delete: (c, id) => b.delete(this.run(() => doc(this.fs, c, id))),
    });
    return b;
  }

  /** Atomic batch of writes (data passed as-is: stamp it with stampCreate/stampUpdate first). */
  async commit(fill: (b: Batch) => void): Promise<WriteResult> {
    return this.settle(this.batch(fill).commit());
  }

  /** Like commit() but rejects instead of resolving 'queued' (used where failure must be detected, e.g. setup). */
  async commitStrict(fill: (b: Batch) => void): Promise<void> {
    await this.batch(fill).commit();
  }
}
