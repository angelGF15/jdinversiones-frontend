import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { CartService } from '../../../core/services/cart/cart.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import {
  buildWhatsAppUrl,
  formatPublicPrice,
} from '../../../core/services/public-catalog/public-catalog.service';
import { PublicCartItem } from '../../../core/models/public-checkout.models';
import { StockBadgeComponent } from '../components/stock-badge/stock-badge.component';

@Component({
  selector: 'app-cart-page',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, StockBadgeComponent],
  templateUrl: './cart-page.component.html',
  styleUrls: ['./cart-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartPageComponent implements OnInit {
  public readonly cartService = inject(CartService);
  public readonly brandingService = inject(BrandingService);
  private readonly seoService = inject(SeoService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  public readonly confirmClearOpen = signal(false);
  public readonly failedImageIds = signal<Record<string, boolean>>({});

  public readonly currencySymbol = computed(
    () => this.cartService.currency().symbol || this.brandingService.currencySymbol()
  );

  public readonly formattedSubtotal = computed(() =>
    formatPublicPrice(this.cartService.subtotal(), this.currencySymbol())
  );

  public readonly canProceedToCheckout = computed(
    () =>
      this.cartService.items().length > 0 &&
      !this.cartService.hasStockIssues() &&
      !this.cartService.loading()
  );

  public readonly whatsappCartUrl = computed(() => {
    const items = this.cartService.items();
    const rawPhone = this.brandingService.contact()?.whatsapp;
    if (!rawPhone || items.length === 0) {
      return null;
    }

    const sym = this.currencySymbol();
    const lines = items.map(
      (item) =>
        `• ${item.quantity}x ${item.name} (SKU: ${item.sku}) - ${formatPublicPrice(item.lineSubtotal, sym)}`
    );
    const message = `Hola ${this.brandingService.companyName()}, quiero consultar sobre mi carrito:\n${lines.join('\n')}\nSubtotal estimado: ${this.formattedSubtotal()}`;
    return buildWhatsAppUrl(rawPhone, message);
  });

  public ngOnInit(): void {
    this.seoService.updateTags({
      title: 'Carrito de compras',
      description: `Revisa los productos de tu carrito, ajusta cantidades y continúa con tu pedido en ${this.brandingService.companyName()}.`,
      path: '/carrito',
      noIndex: true,
    });

    if (this.isBrowser && !this.cartService.loading()) {
      this.cartService
        .loadCart()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe();
    }
  }

  public formatPrice(amount: number): string {
    return formatPublicPrice(amount, this.currencySymbol());
  }

  public isUpdatingItem(productId: string): boolean {
    return this.cartService.updatingProductId() === productId;
  }

  public hasPriceChanged(item: PublicCartItem): boolean {
    return Math.abs(item.unitPrice - item.currentPrice) > 0.001;
  }

  public canIncrement(item: PublicCartItem): boolean {
    return (
      !this.isUpdatingItem(item.productId) &&
      item.isProductActive &&
      item.stockAvailable > 0 &&
      item.quantity < item.stockAvailable
    );
  }

  public canDecrement(item: PublicCartItem): boolean {
    return !this.isUpdatingItem(item.productId) && item.quantity > 1;
  }

  public canAdjustToAvailableStock(item: PublicCartItem): boolean {
    return (
      !this.isUpdatingItem(item.productId) &&
      item.isProductActive &&
      item.stockAvailable > 0 &&
      item.quantity > item.stockAvailable
    );
  }

  public incrementItem(item: PublicCartItem): void {
    if (!this.canIncrement(item)) return;
    this.cartService
      .updateQuantity(item.productId, item.quantity + 1)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });
  }

  public decrementItem(item: PublicCartItem): void {
    if (!this.canDecrement(item)) return;
    this.cartService
      .updateQuantity(item.productId, item.quantity - 1)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });
  }

  public adjustItemToMaxStock(item: PublicCartItem): void {
    if (!this.canAdjustToAvailableStock(item)) return;
    this.cartService
      .updateQuantity(item.productId, item.stockAvailable)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });
  }

  public removeItem(item: PublicCartItem): void {
    if (this.isUpdatingItem(item.productId)) return;
    this.cartService
      .removeItem(item.productId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });
  }

  public requestClearCart(): void {
    this.confirmClearOpen.set(true);
  }

  public cancelClearCart(): void {
    this.confirmClearOpen.set(false);
  }

  public confirmClearCart(): void {
    this.confirmClearOpen.set(false);
    this.cartService
      .clearCart()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });
  }

  public onImageError(itemId: string): void {
    this.failedImageIds.update((map) => ({ ...map, [itemId]: true }));
  }

  public stockIssueMessage(item: PublicCartItem): string {
    if (!item.isProductActive) {
      return 'Este producto ya no está activo en el catálogo. Elimínalo para poder continuar.';
    }
    if (item.stockAvailable <= 0) {
      return 'Sin existencias disponibles por el momento. Elimínalo para poder continuar.';
    }
    return `Solo quedan ${item.stockAvailable} ${item.stockAvailable === 1 ? 'unidad disponible' : 'unidades disponibles'}. Reduce la cantidad para continuar.`;
  }
}
