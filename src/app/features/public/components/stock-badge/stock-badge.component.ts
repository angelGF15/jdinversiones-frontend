import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { PublicAvailabilityStatus } from '../../../../core/models/public-catalog.models';

interface StockBadgeConfig {
  label: string;
  icon: string;
  classes: string;
}

const BADGE_CONFIG: Record<PublicAvailabilityStatus, StockBadgeConfig> = {
  in_stock: {
    label: 'Disponible',
    icon: 'check_circle',
    classes:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80',
  },
  low_stock: {
    label: 'Últimas unidades',
    icon: 'schedule',
    classes:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80',
  },
  out_of_stock: {
    label: 'Agotado',
    icon: 'cancel',
    classes:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/80',
  },
};

@Component({
  selector: 'app-stock-badge',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: './stock-badge.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockBadgeComponent {
  public readonly status = input.required<PublicAvailabilityStatus>();
  public readonly stock = input<number | null>(null);
  public readonly showCount = input<boolean>(false);

  protected readonly config = computed(() => BADGE_CONFIG[this.status()] ?? BADGE_CONFIG.out_of_stock);

  protected readonly labelText = computed(() => {
    const base = this.config().label;
    const stockValue = this.stock();
    if (this.showCount() && stockValue !== null && stockValue > 0) {
      return `${base} (${stockValue})`;
    }
    return base;
  });
}
