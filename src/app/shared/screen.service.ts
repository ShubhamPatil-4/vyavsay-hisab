import { Injectable, computed, inject } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

export type ScreenSize = 'phone' | 'tablet' | 'desktop';

/** Layout breakpoints: phone < 600 px, tablet 600–1023 px, desktop ≥ 1024 px. */
@Injectable({ providedIn: 'root' })
export class ScreenService {
  private bo = inject(BreakpointObserver);
  readonly size = toSignal(
    this.bo
      .observe(['(min-width: 600px)', '(min-width: 1024px)'])
      .pipe(
        map((s): ScreenSize =>
          s.breakpoints['(min-width: 1024px)'] ? 'desktop' : s.breakpoints['(min-width: 600px)'] ? 'tablet' : 'phone',
        ),
      ),
    { initialValue: this.current() },
  );
  readonly isPhone = computed(() => this.size() === 'phone');
  readonly isTablet = computed(() => this.size() === 'tablet');
  readonly isDesktop = computed(() => this.size() === 'desktop');

  private current(): ScreenSize {
    if (typeof window === 'undefined') return 'phone';
    const w = window.innerWidth;
    return w >= 1024 ? 'desktop' : w >= 600 ? 'tablet' : 'phone';
  }
}
