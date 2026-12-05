import { Component, model } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';

const OPS = ['+', '−', '×', '÷'] as const;
type Op = (typeof OPS)[number];
const isOp = (c: string): c is Op => (OPS as readonly string[]).includes(c);

/**
 * Evaluates a keypad expression such as "1200+350×2" (×/÷ before +/−). A trailing operator is ignored.
 * Returns 0 for an empty or invalid expression; result rounded to 2 decimals.
 */
export function evalExpr(expr: string): number {
  const tokens = expr.match(/\d+(?:\.\d*)?|\.\d+|[+−×÷]/g) ?? [];
  if (tokens.length && isOp(tokens[tokens.length - 1])) tokens.pop();
  if (!tokens.length) return 0;
  // pass 1: × ÷
  const terms: (number | Op)[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '×' || t === '÷') {
      const a = terms.pop() as number;
      const b = Number(tokens[++i]);
      terms.push(t === '×' ? a * b : b === 0 ? NaN : a / b);
    } else terms.push(isOp(t) ? t : Number(t));
  }
  // pass 2: + −
  let total = terms[0] as number;
  for (let i = 1; i < terms.length; i += 2) total = terms[i] === '+' ? total + (terms[i + 1] as number) : total - (terms[i + 1] as number);
  return isFinite(total) ? Math.round(total * 100) / 100 : 0;
}

/** True when the expression contains an operator, i.e. the result differs from what is typed. */
export const hasOp = (expr: string) => /[+−×÷]/.test(expr);

/** Big on-screen calculator keypad for money entry (phone). Two-way bound text: [(expr)]. */
@Component({
  selector: 'app-amount-pad',
  imports: [MatIconModule, TranslocoPipe],
  templateUrl: './amount-pad.html',
  styleUrl: './amount-pad.scss',
  host: { '(window:keydown)': 'onKey($event)' },
})
export class AmountPad {
  readonly expr = model('');

  press(k: string): void {
    const s = this.expr();
    if (k === 'C') return this.expr.set('');
    if (k === '⌫') return this.expr.set(s.slice(0, -1));
    if (k === '=') {
      const v = evalExpr(s);
      return this.expr.set(v ? String(v) : '');
    }
    if (s.length >= 24) return;
    if (isOp(k)) {
      if (!s) return; // no leading operator
      return this.expr.set(isOp(s.at(-1)!) ? s.slice(0, -1) + k : s + k);
    }
    const current = s.split(/[+−×÷]/).pop() ?? '';
    if (k === '.') {
      if (current.includes('.')) return;
      return this.expr.set(s + (current ? '.' : '0.'));
    }
    // digit: no leading zeros like "007"; max 2 decimals
    if (current === '0') return this.expr.set(s.slice(0, -1) + k);
    if (/\.\d{2}$/.test(current)) return;
    this.expr.set(s + k);
  }

  /** Physical keyboard (desktop / tablet) — ignored while typing in a text field. */
  onKey(e: KeyboardEvent): void {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const map: Record<string, string> = { '+': '+', '-': '−', '*': '×', x: '×', '/': '÷', Enter: '=', '=': '=', Backspace: '⌫', Escape: 'C', Delete: 'C', '.': '.' };
    const k = /^\d$/.test(e.key) ? e.key : map[e.key];
    if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    this.press(k);
  }
}
