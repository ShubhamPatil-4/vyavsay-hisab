import { TestBed } from '@angular/core/testing';
import en from '../assets/i18n/en.json';
import mr from '../assets/i18n/mr.json';

type Tree = { [k: string]: string | Tree };
function keys(o: Tree, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [prefix + k] : keys(v, prefix + k + '.')));
}

describe('i18n files', () => {
  it('mr.json and en.json have exactly the same keys', () => {
    TestBed.resetTestingModule();
    const e = keys(en as Tree).sort();
    const m = keys(mr as Tree).sort();
    expect(m.filter((k) => !e.includes(k))).toEqual([]);
    expect(e.filter((k) => !m.includes(k))).toEqual([]);
  });

  it('no empty translations', () => {
    const empty = (o: Tree) => keys(o).filter((k) => k.split('.').reduce<any>((a, p) => a[p], o) === '');
    expect(empty(en as Tree)).toEqual([]);
    expect(empty(mr as Tree)).toEqual([]);
  });
});
