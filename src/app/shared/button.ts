import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

export type BtnVariant = 'primary' | 'outline' | 'text' | 'danger' | 'success' | '';

/**
 * The app's one text button. Put it on a native <button> or <a> so forms, (click), routerLink,
 * mat-dialog-close, matTooltip and disabled all keep working:
 *
 *   <button app-btn type="submit">Save</button>                      primary (default)
 *   <button app-btn="outline" icon="add" (click)="add()">Add</button>
 *   <a app-btn="text" routerLink="/owner/sprays" iconEnd="chevron_right">View all</a>
 *   <button app-btn="danger" size="lg" [loading]="busy()">…</button>
 *
 * Variants: primary · outline · text · danger (red, "you gave") · success (green, "you got").
 * The old helper classes still work: .btn-gave → danger, .btn-got → success, .big → size lg.
 * Round icon-only buttons stay Material `mat-icon-button`.
 */
@Component({
  selector: 'button[app-btn], a[app-btn]',
  imports: [MatIconModule, MatProgressSpinnerModule],
  templateUrl: './button.html',
  styleUrl: './button.scss',
  host: {
    class: 'app-btn',
    '[class.v-primary]': "variant() === 'primary' || variant() === ''",
    '[class.v-outline]': "variant() === 'outline'",
    '[class.v-text]': "variant() === 'text'",
    '[class.v-danger]': "variant() === 'danger'",
    '[class.v-success]': "variant() === 'success'",
    '[class.lg]': "size() === 'lg'",
    '[class.sm]': "size() === 'sm'",
    '[class.full]': 'full()',
    '[class.is-loading]': 'loading()',
    '[attr.aria-busy]': 'loading() || null',
  },
})
export class AppButton {
  /** Look of the button (attribute value: `app-btn="outline"`). Empty = primary. */
  readonly variant = input<BtnVariant>('', { alias: 'app-btn' });
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  /** Material icon name shown before / after the label. */
  readonly icon = input<string>('');
  readonly iconEnd = input<string>('');
  /** Shows a spinner in place of the start icon (pair with [disabled]). */
  readonly loading = input(false);
  /** Stretch to the full width of the parent. */
  readonly full = input(false);
}
