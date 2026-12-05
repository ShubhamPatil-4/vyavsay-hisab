import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { PeopleService } from '../core/people.service';
import { RatesService } from '../core/rates.service';
import { DEFAULT_RATES } from '../core/models';
import { UiService } from '../shared/ui.service';
import { FarmerNew } from './farmer-new';

/** Add farmer: what gets saved, and that nothing is silently skipped. */
describe('FarmerNew — save', () => {
  let saved: { farmers: object[]; plots: object[] };
  let existing: object[];
  let searchFails: boolean;
  let confirmAnswer: boolean;
  let nav: unknown[];
  let cmp: FarmerNew;

  beforeEach(() => {
    saved = { farmers: [], plots: [] };
    existing = [];
    searchFails = false;
    confirmAnswer = true;
    nav = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PeopleService,
          useValue: {
            searchFarmers: async () => {
              if (searchFails) throw new Error('offline');
              return existing;
            },
            saveFarmer: async (v: object) => (saved.farmers.push(v), 'F1'),
            savePlot: async (v: object) => (saved.plots.push(v), 'P1'),
          },
        },
        { provide: RatesService, useValue: { load: async () => undefined, rates: () => DEFAULT_RATES } },
        { provide: UiService, useValue: { saved: () => undefined, error: (e: unknown) => { throw e; }, confirm: async () => confirmAnswer } },
        { provide: Router, useValue: { navigate: async (...a: unknown[]) => (nav.push(a), true) } },
        { provide: Location, useValue: { back: () => undefined } },
      ],
    });
    cmp = TestBed.runInInjectionContext(() => new FarmerNew());
    cmp.farmer.setValue({ name: 'Mayur Salunkhe', village: 'Mayani', mobile: '7767857701' });
  });

  it('Save & add spray: saves farmer + plot (430 plants 4×7) and opens the spray screen', async () => {
    cmp.plot.setValue({ name: 'Varcha', plants: 430, rowFt: 4, plantFt: 7, gunthaDirect: null });
    await cmp.save(true);
    expect(saved.farmers).toEqual([{ name: 'Mayur Salunkhe', village: 'Mayani', mobile: '7767857701' }]);
    expect(saved.plots).toEqual([{ farmerId: 'F1', name: 'Varcha', plants: 430, rowFt: 4, plantFt: 7, gunthaDirect: null }]);
    expect(cmp.calc().guntha).toBe(11.06);
    expect(nav[0]).toEqual([['/owner/spray/new'], { queryParams: { farmerId: 'F1', plotId: 'P1' }, replaceUrl: true }]);
  });

  it('Save only: farmer without a plot is saved and opens the farmer page', async () => {
    await cmp.save(false);
    expect(saved.farmers.length).toBe(1);
    expect(saved.plots.length).toBe(0);
    expect(nav[0]).toEqual([['/owner/farmers', 'F1'], { replaceUrl: true }]);
  });

  it('Save & add spray without a plot is blocked (a spray needs a plot)', async () => {
    await cmp.save(true);
    expect(saved.farmers.length).toBe(0);
    expect(cmp.plotError()).toBe('fn.needPlot');
  });

  it('same name + village: asks first; "Add anyway" saves, "Cancel" does not', async () => {
    existing = [{ id: 'X', name: 'Mayur Salunkhe', nameLower: 'mayur salunkhe', villageLower: 'mayani', village: 'Mayani' }];
    confirmAnswer = false;
    await cmp.save(false);
    expect(saved.farmers.length).toBe(0);
    confirmAnswer = true;
    await cmp.save(false);
    expect(saved.farmers.length).toBe(1);
  });

  it('still saves when the duplicate check cannot run (offline)', async () => {
    searchFails = true;
    await cmp.save(false);
    expect(saved.farmers.length).toBe(1);
  });

  it('guntha entered directly (40) is saved as a direct plot', async () => {
    cmp.setMode('direct');
    cmp.plot.setValue({ name: 'Mala', plants: null, rowFt: null, plantFt: null, gunthaDirect: 40 });
    await cmp.save(true);
    expect(saved.plots[0]).toMatchObject({ name: 'Mala', gunthaDirect: 40, plants: 0 });
    expect(cmp.calc().amount).toBe(1800);
  });
});

describe('FarmerNew — template wiring', () => {
  it('the form submit (Save & add spray) is handled and never reloads the page', async () => {
    const { readFileSync } = await import('node:fs');
    const html = readFileSync('src/app/owner/farmer-new.html', 'utf8');
    // ngSubmit needs [formGroup] or FormsModule — this form has neither, so it must use the native submit.
    expect(html).toContain('(submit)="onSubmit($event)"');
    expect(html).not.toContain('(ngSubmit)');
  });
});
