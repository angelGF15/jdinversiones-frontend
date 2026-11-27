import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { CartService } from '../../../../core/services/cart/cart.service';
import { BrandingService } from '../../../../core/services/branding/branding.service';
import {
  buildWhatsAppUrl,
  formatPublicPrice,
} from '../../../../core/services/public-catalog/public-catalog.service';
import { PublicCartItem } from '../../../../core/models/public-checkout.models';

@Component({
  selector: 'app-cart-drawer',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule],
  templateUrl: './cart-drawer.component.html',
  styleUrls: ['./cart-drawer.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartDrawerComponent {
  public readonly cartService = inject(CartService);
  public readonly brandingService = inject(BrandingService);
  private readonly destroyRef = inject(DestroyRef);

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
        `• ${item.quantity}x ${item.name} (${formatPublicPrice(item.lineSubtotal, sym)})`
    );
    const message = `Hola ${this.brandingService.companyName()}, quiero consultar sobre mi carrito:\n${lines.join('\n')}\nSubtotal estimado: ${this.formattedSubtotal()}`;
    return buildWhatsAppUrl(rawPhone, message);
  });

  @HostListener('document:keydown.escape')
  public onEscapeKey(): void {
    if (this.cartService.drawerOpen()) {
      this.cartService.closeDrawer();
    }
  }

  public formatPrice(amount: number): string {
    return formatPublicPrice(amount, this.currencySymbol());
  }

  public isUpdatingItem(productId: string): boolean {
    return this.cartService.updatingProductId() === productId;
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

  public removeItem(item: PublicCartItem): void {
    if (this.isUpdatingItem(item.productId)) return;
    this.cartService
      .removeItem(item.productId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });
  }

  public onImageError(itemId: string): void {
    this.failedImageIds.update((map) => ({ ...map, [itemId]: true }));
  }

  public stockIssueText(item: PublicCartItem): string {
    if (!item.isProductActive) {
      return 'Este producto ya no está disponible en el catálogo.';
    }
    if (item.stockAvailable <= 0) {
      return 'Sin existencias disponibles en este momento.';
    }
    return `Solo quedan ${item.stockAvailable} ${item.stockAvailable === 1 ? 'unidad disponible' : 'unidades disponibles'}.`;
  }
}
