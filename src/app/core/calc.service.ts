import { Injectable } from '@angular/core';
import { addDays } from './date.util';
import { DEFAULT_RATES, Rates } from './models';

export interface CalcInput {
  plants?: number | null;
  rowFt?: number | null;
  plantFt?: number | null;
  /** If > 0, used instead of plants × spacing. */
  gunthaDirect?: number | null;
}

export interface CalcResult {
  spacing: number;
  areaSqft: number;
  guntha: number;
  acre: number;
  amount: number;
  driverAmount: number;
  profit: number;
  water: number;
  direct: boolean;
}

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (n: number | null | undefined): number => (typeof n === 'number' && isFinite(n) && n > 0 ? n : 0);

/**
 * All spray formulas live here. Pure functions — no Firestore, no state.
 * Guntha → 2 decimals, rupees → nearest rupee, water → 2 decimals.
 */
@Injectable({ providedIn: 'root' })
export class CalcService {
  calc(input: CalcInput, rates: Rates = DEFAULT_RATES): CalcResult {
    const plants = num(input.plants);
    const spacing = num(input.rowFt) * num(input.plantFt);
    const areaSqft = plants * spacing;
    const direct = num(input.gunthaDirect) > 0;
    const guntha = direct ? round2(num(input.gunthaDirect)) : round2(areaSqft / rates.sqftPerGuntha);
    return {
      spacing,
      areaSqft,
      guntha,
      acre: round2(guntha / 40),
      ...this.money(guntha, rates.rate, rates.driverRate),
      water: this.water(plants, rates),
      direct,
    };
  }

  /** Money for a given guntha and the locked rates of a spray. */
  money(guntha: number, rate: number, driverRate: number): { amount: number; driverAmount: number; profit: number } {
    const amount = Math.round(guntha * rate);
    const driverAmount = Math.round(guntha * driverRate);
    return { amount, driverAmount, profit: amount - driverAmount };
  }

  water(plants: number, rates: Rates = DEFAULT_RATES): number {
    if (!plants || plants <= 0) return 0;
    return round2(plants * rates.waterMult * rates.waterFactor + rates.pumpExtra);
  }

  nextDue(sprayDate: string, repeatDays: number): string {
    return addDays(sprayDate, repeatDays);
  }
}
