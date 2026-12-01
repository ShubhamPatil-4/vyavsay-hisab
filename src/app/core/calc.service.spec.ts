import { CalcService } from './calc.service';
import { DEFAULT_RATES } from './models';
import { addDays, shortDate, weekStart, monthEnd } from './date.util';

describe('CalcService', () => {
  const calc = new CalcService();

  it('430 plants at 4 × 7 ft → 11.06 guntha, ₹498, driver ₹55, profit ₹443, water 48 L', () => {
    const r = calc.calc({ plants: 430, rowFt: 4, plantFt: 7 });
    expect(r.spacing).toBe(28);
    expect(r.areaSqft).toBe(12040);
    expect(r.guntha).toBe(11.06);
    expect(r.acre).toBe(0.28);
    expect(r.amount).toBe(498);
    expect(r.driverAmount).toBe(55);
    expect(r.profit).toBe(443);
    expect(r.water).toBe(48);
    expect(r.direct).toBe(false);
  });

  it('direct 40 guntha → ₹1800 farmer, ₹200 driver, 1 acre', () => {
    const r = calc.calc({ gunthaDirect: 40 });
    expect(r.guntha).toBe(40);
    expect(r.acre).toBe(1);
    expect(r.amount).toBe(1800);
    expect(r.driverAmount).toBe(200);
    expect(r.profit).toBe(1600);
    expect(r.direct).toBe(true);
  });

  it('direct guntha wins over plants', () => {
    const r = calc.calc({ plants: 430, rowFt: 4, plantFt: 7, gunthaDirect: 10 });
    expect(r.guntha).toBe(10);
    expect(r.amount).toBe(450);
    expect(r.water).toBe(48);
  });

  it('0 plants → 0 water and 0 amounts; negatives ignored', () => {
    const r = calc.calc({ plants: 0, rowFt: 4, plantFt: 7 });
    expect(r.water).toBe(0);
    expect(r.guntha).toBe(0);
    expect(r.amount).toBe(0);
    expect(calc.calc({ plants: -5, rowFt: 4, plantFt: 7 }).guntha).toBe(0);
  });

  it('uses custom rates', () => {
    const r = calc.calc({ gunthaDirect: 10 }, { ...DEFAULT_RATES, rate: 50, driverRate: 6 });
    expect(r.amount).toBe(500);
    expect(r.driverAmount).toBe(60);
  });

  it('money() uses locked rates and rounds to rupee', () => {
    expect(calc.money(11.06, 45, 5)).toEqual({ amount: 498, driverAmount: 55, profit: 443 });
  });

  it('nextDue adds repeat days', () => {
    expect(calc.nextDue('2026-11-28', 7)).toBe('2026-12-05');
    expect(calc.nextDue('2026-11-28', 6)).toBe('2026-12-04');
  });
});

describe('date utils', () => {
  it('formats short dates', () => {
    expect(shortDate('2026-11-21')).toBe('21 Nov 26');
    expect(shortDate('2026-01-05')).toBe('5 Jan 26');
  });
  it('adds days across months', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
  });
  it('week start is Monday, month end correct', () => {
    expect(weekStart('2026-11-28')).toBe('2026-11-23');
    expect(monthEnd('2026-02-10')).toBe('2026-02-28');
  });
});
