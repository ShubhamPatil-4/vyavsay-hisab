import { Doc, Payment, Spray } from '../core/models';

export interface LedgerRow {
  id: string;
  kind: 'spray' | 'payment';
  date: string;
  plot: string;
  guntha: number | null;
  medicine: string;
  gave: number;
  got: number;
  /** Balance after this entry (what the farmer owes). */
  balance: number;
  spray?: Doc<Spray>;
  payment?: Doc<Payment>;
}

const ts = (x: { createdAt?: { toMillis?: () => number } | null }) => x.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;

/**
 * Builds khata-book rows, newest first, with running balance.
 * `currentBalance` is the all-time balance (aggregation) → the top row's balance; each older row
 * is obtained by undoing the newer entry. Only a contiguous newest prefix is shown: if a source has
 * more pages, rows older than (or equal to) that source's last loaded date are held back.
 */
export function buildLedger(
  sprays: Doc<Spray>[],
  payments: Doc<Payment>[],
  currentBalance: number,
  sprayCutoff: string | null,
  paymentCutoff: string | null,
): LedgerRow[] {
  const cut = [sprayCutoff, paymentCutoff].filter((c): c is string => !!c).sort().pop() ?? null;
  const rows: Omit<LedgerRow, 'balance'>[] = [
    ...sprays
      .filter((s) => s.status === 'done')
      .map((s) => ({
        id: s.id,
        kind: 'spray' as const,
        date: s.date,
        plot: s.plotName,
        guntha: s.guntha,
        medicine: s.medicine,
        gave: s.amount,
        got: 0,
        spray: s,
        _t: ts(s),
      })),
    ...payments.map((p) => ({
      id: p.id,
      kind: 'payment' as const,
      date: p.date,
      plot: '',
      guntha: null,
      medicine: p.note,
      gave: 0,
      got: p.amount,
      payment: p,
      _t: ts(p),
    })),
  ]
    .filter((r) => !cut || r.date > cut)
    .sort((a, b) => (a.date === b.date ? b._t - a._t : a.date < b.date ? 1 : -1))
    .map(({ _t, ...r }) => r);

  let bal = currentBalance;
  return rows.map((r) => {
    const row = { ...r, balance: bal };
    bal = bal - r.gave + r.got;
    return row;
  });
}
