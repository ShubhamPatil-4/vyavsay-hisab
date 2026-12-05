import { TestBed } from '@angular/core/testing';
import { DbService } from './db.service';
import { Doc, Spray } from './models';
import { SprayInput, SprayService } from './spray.service';

/** Records every write instead of talking to Firestore. */
class FakeDb {
  ops: [string, string, string, Record<string, unknown>?][] = [];
  listResult: unknown[] = [];
  private n = 0;
  uid = 'admin';
  now = () => 'NOW';
  newId = () => `id${++this.n}`;
  stampCreate = (d: object) => ({ ...d });
  stampUpdate = (d: object) => ({ ...d });
  q = (col: string, ...cs: unknown[]) => ({ col, cs });
  list = async () => this.listResult;
  get = async () => null;
  update = async (c: string, id: string, d: Record<string, unknown>) => {
    this.ops.push(['update', c, id, d]);
    return 'saved';
  };
  commit = async (fill: (b: unknown) => void) => {
    fill({
      set: (c: string, id: string, d: Record<string, unknown>) => this.ops.push(['set', c, id, d]),
      update: (c: string, id: string, d: Record<string, unknown>) => this.ops.push(['update', c, id, d]),
      delete: (c: string, id: string) => this.ops.push(['delete', c, id]),
    });
    return 'saved';
  };
}

const input = (date: string, over: Partial<SprayInput> = {}): SprayInput => ({
  farmerId: 'f1',
  farmerName: 'Mayur',
  village: 'Mayani',
  plotId: 'p1',
  plotName: 'Varcha',
  driverId: null,
  driverName: '',
  date,
  seasonId: 's1',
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
  status: 'done',
  ...over,
});

const planned = (id: string, date: string, plotId = 'p1') => ({ id, date, plotId, status: 'planned' }) as unknown as Doc<Spray>;

describe('SprayService — repeated sprays', () => {
  let db: FakeDb;
  let svc: SprayService;

  beforeEach(() => {
    db = new FakeDb();
    TestBed.configureTestingModule({ providers: [{ provide: DbService, useValue: db }] });
    svc = TestBed.inject(SprayService);
  });

  it('every new spray for the same farmer + plot is a NEW record (nothing overwritten)', async () => {
    await svc.saveSpray(input('2026-12-01'));
    await svc.saveSpray(input('2026-12-08'));
    await svc.saveSpray(input('2026-12-15'));
    const sets = db.ops.filter((o) => o[0] === 'set' && o[1] === 'sprays');
    expect(sets.length).toBe(3);
    expect(new Set(sets.map((o) => o[2])).size).toBe(3); // 3 different ids
    expect(sets.map((o) => o[3]!['date'])).toEqual(['2026-12-01', '2026-12-08', '2026-12-15']);
    expect(sets.every((o) => o[3]!['amount'] === 498 && o[3]!['doneAt'] === 'NOW')).toBe(true);
  });

  it('"also plan next spray" adds a Planned spray repeatDays later with the same locked amount', async () => {
    await svc.saveSpray(input('2026-12-01'), undefined, { days: 7 });
    const sets = db.ops.filter((o) => o[0] === 'set');
    expect(sets.length).toBe(2);
    expect(sets[1][3]).toMatchObject({ date: '2026-12-08', status: 'planned', amount: 498, doneAt: null });
  });

  it('a new Done spray removes the Planned spray it fulfils (same batch)', async () => {
    await svc.saveSpray(input('2026-12-07'), undefined, undefined, 'plan1');
    expect(db.ops.some((o) => o[0] === 'delete' && o[2] === 'plan1')).toBe(true);
    expect(db.ops.filter((o) => o[0] === 'set').length).toBe(1);
  });

  it('picks the right Planned spray to replace', () => {
    const list = [planned('later', '2026-12-20'), planned('due', '2026-12-08'), planned('otherPlot', '2026-12-08', 'p2')];
    expect(svc.plannedToReplace(list, 'p1', '2026-12-07')?.id).toBe('due'); // 1 day early → replaces it
    expect(svc.plannedToReplace(list, 'p1', '2026-12-10')?.id).toBe('due'); // 2 days late → replaces it
    expect(svc.plannedToReplace(list, 'p1', '2026-12-01')).toBeNull(); // a week early → keep it
    expect(svc.plannedToReplace(list, 'p3', '2026-12-08')).toBeNull(); // other plot → nothing
  });

  it('editing a spray updates the same record', async () => {
    await svc.saveSpray(input('2026-12-01', { amount: 500 }), 'sprayX');
    expect(db.ops[0]).toEqual(['update', 'sprays', 'sprayX', expect.objectContaining({ amount: 500 })]);
  });
});
