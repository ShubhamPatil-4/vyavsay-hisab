import { Pipe, PipeTransform } from '@angular/core';
import { shortDate } from '../core/date.util';

const inrFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const numFmt = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹ 24,390 — Indian grouping, Western digits, whole rupees. */
export function formatInr(v: number | null | undefined): string {
  const n = Math.round(Number(v ?? 0));
  return `₹ ${inrFmt.format(n)}`;
}

export function formatGuntha(v: number | null | undefined): string {
  return numFmt.format(Number(v ?? 0));
}

@Pipe({ name: 'inr' })
export class InrPipe implements PipeTransform {
  transform(v: number | null | undefined): string {
    return formatInr(v);
  }
}

@Pipe({ name: 'guntha' })
export class GunthaPipe implements PipeTransform {
  transform(v: number | null | undefined): string {
    return formatGuntha(v);
  }
}

/** '2026-11-21' → '21 Nov 26' */
@Pipe({ name: 'sdate' })
export class ShortDatePipe implements PipeTransform {
  transform(v: string | null | undefined): string {
    return shortDate(v);
  }
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? '')
    .trim()
    .split(/\s+/)
    .map((p) => p.replace(/[^\p{L}\p{M}\p{N}]/gu, ''))
    .filter(Boolean);
  return parts
    .slice(0, 2)
    .map((p) => Array.from(p)[0] ?? '')
    .join('')
    .toUpperCase();
}

@Pipe({ name: 'initials' })
export class InitialsPipe implements PipeTransform {
  transform(v: string | null | undefined): string {
    return initials(v);
  }
}

export const PIPES = [InrPipe, GunthaPipe, ShortDatePipe, InitialsPipe] as const;
