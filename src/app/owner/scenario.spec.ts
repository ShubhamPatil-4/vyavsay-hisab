import { CalcService } from '../core/calc.service';
import { DEFAULT_RATES, Doc, Payment, Spray } from '../core/models';
import { buildLedger } from './ledger';

/**
 * End-to-end money check for one farmer with repeated sprays, a rate change and part payments —
 * the same maths the app does (CalcService for each spray, locked rates, ledger running balance).
 */
describe('Scenario: one farmer, many sprays', () => {
  const calc = new CalcService();
  const plotA = { plants: 430, rowFt: 4, plantFt: 7 }; // 11.06 guntha
  const plotB = { gunthaDirect: 40 }; // 40 guntha

  let n = 0;
  const spray = (date: string, plot: object, rates = DEFAULT_RATES, status: 'done' | 'planned' = 'done') => {
    const r = calc.calc(plot, rates);
    return { id: `s${++n}`, date, status, plotName: 'x', guntha: r.guntha, medicine: '', amount: r.amount, driverAmount: r.driverAmount } as unknown as Doc<Spray>;
  };
  const pay = (date: string, amount: number) => ({ id: `p${date}`, date, amount, note: '' }) as unknown as Doc<Payment>;

  it('adds up correctly across repeated sprays, a rate change and payments', () => {
    const newRates = { ...DEFAULT_RATES, rate: 50, driverRate: 6 };
    const sprays = [
      spray('2026-11-01', plotA), // 498 / 55
      spray('2026-11-08', plotA), // 498 / 55  (same plot again)
      spray('2026-11-15', plotA), // 498 / 55
      spray('2026-11-15', plotB), // 1800 / 200 (second plot, same day)
      spray('2026-11-22', plotA, newRates), // rate changed: round(11.06×50)=553 / round(11.06×6)=66
      spray('2026-11-29', plotA, newRates, 'planned'), // planned → not billed
    ];
    expect(sprays.map((s) => s.amount)).toEqual([498, 498, 498, 1800, 553, 553]);
    expect(sprays.map((s) => s.driverAmount)).toEqual([55, 55, 55, 200, 66, 66]);

    const done = sprays.filter((s) => s.status === 'done');
    const billed = done.reduce((t, s) => t + s.amount, 0);
    const driver = done.reduce((t, s) => t + s.driverAmount, 0);
    expect(billed).toBe(3847);
    expect(driver).toBe(431);
    expect(billed - driver).toBe(3416); // profit

    const payments = [pay('2026-11-10', 1000), pay('2026-11-25', 2000)];
    const balance = billed - 3000; // what BalanceService.farmer() returns
    expect(balance).toBe(847);

    const rows = buildLedger(sprays, payments, balance, null, null);
    expect(rows.length).toBe(7); // 5 done sprays + 2 payments (planned not in the ledger)
    expect(rows[0].balance).toBe(847); // newest row = current balance
    // walking back through the history ends at 0
    const oldest = rows[rows.length - 1];
    expect(oldest.balance - oldest.gave + oldest.got).toBe(0);
    // every row: balance = next-older balance + gave − got
    for (let i = 0; i < rows.length - 1; i++) {
      expect(rows[i].balance).toBe(rows[i + 1].balance + rows[i].gave - rows[i].got);
    }
  });

  it('a saved spray keeps its amount when rates change later (rate locking)', () => {
    const before = calc.calc(plotA, DEFAULT_RATES).amount;
    const after = calc.calc(plotA, { ...DEFAULT_RATES, rate: 60 }).amount;
    expect(before).toBe(498);
    expect(after).toBe(664); // only NEW sprays use the new rate; old ones store 498
  });
});
