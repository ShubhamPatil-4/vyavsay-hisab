import { buildLedger } from './ledger';
import { Doc, Payment, Spray } from '../core/models';

const spray = (id: string, date: string, amount: number, status: 'done' | 'planned' = 'done') =>
  ({ id, date, amount, status, plotName: 'A', guntha: 1, medicine: '' }) as unknown as Doc<Spray>;
const pay = (id: string, date: string, amount: number) => ({ id, date, amount, note: '' }) as unknown as Doc<Payment>;

describe('buildLedger', () => {
  it('running balance matches done sprays − payments; planned ignored', () => {
    const s = [spray('s1', '2026-11-01', 498), spray('s2', '2026-11-08', 498), spray('s3', '2026-11-15', 498, 'planned')];
    const p = [pay('p1', '2026-11-05', 300)];
    const balance = 498 + 498 - 300; // what the aggregation returns
    const rows = buildLedger(s, p, balance, null, null);
    expect(rows.map((r) => r.id)).toEqual(['s2', 'p1', 's1']);
    expect(rows.map((r) => r.balance)).toEqual([696, 198, 498]);
    // oldest row's balance minus its own effect = 0 (start of history)
    const oldest = rows[rows.length - 1];
    expect(oldest.balance - oldest.gave + oldest.got).toBe(0);
  });

  it('holds back rows older than a source that has more pages', () => {
    const s = [spray('s2', '2026-11-08', 100), spray('s1', '2026-11-01', 100)];
    const p = [pay('p2', '2026-11-20', 50), pay('p1', '2026-11-10', 50)];
    const rows = buildLedger(s, p, 500, null, '2026-11-10');
    expect(rows.map((r) => r.id)).toEqual(['p2']);
  });
});
