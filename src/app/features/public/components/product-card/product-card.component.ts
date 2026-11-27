import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PublicProductCard } from '../../../../core/models/public-catalog.models';
import { formatPublicPrice } from '../../../../core/services/public-catalog/public-catalog.service';
import { StockBadgeComponent } from '../stock-badge/stock-badge.component';

export type ProductCardVariant = 'standard' | 'bento-featured' | 'bento-compact';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [CommonModule, RouterModule, StockBadgeComponent],
  templateUrl: './product-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCardComponent {
  public readonly product = input.required<PublicProductCard>();
  public readonly currencySymbol = input<string>('L');
  public readonly variant = input<ProductCardVariant>('standard');

  protected readonly primaryImgError = signal(false);
  protected readonly secondaryImgError = signal(false);

  protected readonly formattedPrice = computed(() =>
    formatPublicPrice(this.product().price, this.currencySymbol())
  );

  protected readonly hasPrimaryImage = computed(
    () => !!this.product().primaryImageUrl && !this.primaryImgError()
  );

  protected readonly hasSecondaryImage = computed(
    () => !!this.product().secondaryImageUrl && !this.secondaryImgError()
  );

  constructor() {
    effect(() => {
      // Reiniciar banderas de error si cambia el producto reciclado en la vista
      this.product().id;
      this.primaryImgError.set(false);
      this.secondaryImgError.set(false);
    });
  }

  protected onPrimaryImgError(): void {
    this.primaryImgError.set(true);
  }

  protected onSecondaryImgError(): void {
    this.secondaryImgError.set(true);
  }
}
