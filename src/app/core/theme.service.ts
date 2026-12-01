import { Injectable, signal } from '@angular/core';

export type Theme = 'light' | 'dark';
const KEY = 'sprayHisab.theme';

/** Light / dark theme. Always starts in LIGHT unless the user picked dark (saved in localStorage). */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<Theme>(this.stored());

  constructor() {
    this.apply(this.theme());
  }

  private stored(): Theme {
    try {
      return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }

  private apply(t: Theme): void {
    const root = document.documentElement;
    root.classList.toggle('dark-theme', t === 'dark');
    root.style.colorScheme = t;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#111511' : '#2e7d32');
  }

  set(t: Theme): void {
    this.theme.set(t);
    this.apply(t);
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* private mode */
    }
  }

  toggle(): void {
    this.set(this.theme() === 'dark' ? 'light' : 'dark');
  }
}
