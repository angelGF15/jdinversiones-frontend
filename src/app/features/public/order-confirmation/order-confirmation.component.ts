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
import { ActivatedRoute, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { CartService } from '../../../core/services/cart/cart.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import {
  buildWhatsAppUrl,
  formatPublicPrice,
} from '../../../core/services/public-catalog/public-catalog.service';
import { PublicOrderSummary } from '../../../core/models/public-checkout.models';

@Component({
  selector: 'app-order-confirmation',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule],
  templateUrl: './order-confirmation.component.html',
  styleUrls: ['./order-confirmation.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderConfirmationComponent implements OnInit {
  public readonly brandingService = inject(BrandingService);
  private readonly cartService = inject(CartService);
  private readonly route = inject(ActivatedRoute);
  private readonly seoService = inject(SeoService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  public readonly orderNumber = signal<string>('');
  public readonly order = signal<PublicOrderSummary | null>(null);
  public readonly loading = signal<boolean>(true);
  public readonly notFound = signal<boolean>(false);
  public readonly error = signal<string | null>(null);
  public readonly orderNumberCopied = signal<boolean>(false);
  public readonly failedImageIds = signal<Record<string, boolean>>({});

  public readonly currencySymbol = computed(() => {
    const code = this.order()?.currency;
    if (code && code === this.brandingService.currencyCode()) {
      return this.brandingService.currencySymbol();
    }
    if (code === 'USD') return '$';
    if (code === 'HNL') return 'L';
    return this.brandingService.currencySymbol();
  });

  public readonly statusBadgeText = computed(() => {
    const current = this.order();
    if (!current) return 'Pendiente de validación';
    const normalized = current.statusCode.toUpperCase();
    if (!normalized || normalized.includes('PEND')) {
      return 'Pendiente de validación';
    }
    return current.statusName || 'Pendiente de validación';
  });

  public readonly whatsappOrderUrl = computed(() => {
    const rawPhone = this.brandingService.contact()?.whatsapp;
    if (!rawPhone) {
      return null;
    }

    const current = this.order();
    if (!current) {
      const refNumber = this.orderNumber();
      const fallbackMsg = refNumber
        ? `Hola ${this.brandingService.companyName()}, quiero consultar el estado de mi pedido ${refNumber}.`
        : `Hola ${this.brandingService.companyName()}, quiero consultar el estado de mi pedido.`;
      return buildWhatsAppUrl(rawPhone, fallbackMsg);
    }

    const customerName = `${current.shippingAddress.firstName} ${current.shippingAddress.lastName}`.trim();
    const formattedTotal = formatPublicPrice(current.total, this.currencySymbol());
    const message = [
      `Hola ${this.brandingService.companyName()}, acabo de registrar mi pedido y deseo enviar el comprobante / coordinar la entrega:`,
      `• Pedido: ${current.orderNumber}`,
      `• Cliente: ${customerName}`,
      `• Método de pago: ${current.paymentMethodName}`,
      `• Total: ${formattedTotal}`,
    ].join('\n');

    return buildWhatsAppUrl(rawPhone, message);
  });

  public ngOnInit(): void {
    this.seoService.updateTags({
      title: 'Pedido confirmado',
      description: `Resumen y pasos de validación de tu pedido en ${this.brandingService.companyName()}.`,
      noIndex: true,
    });

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const numberParam = params.get('orderNumber')?.trim() ?? '';
        this.orderNumber.set(numberParam);

        if (numberParam) {
          this.seoService.updateTags({
            title: `Pedido confirmado ${numberParam}`,
            description: `Detalle del pedido ${numberParam} en ${this.brandingService.companyName()}.`,
            path: `/pedido-confirmado/${encodeURIComponent(numberParam)}`,
            noIndex: true,
          });
        }

        this.resolveOrder(numberParam);
      });
  }

  public formatPrice(amount: number): string {
    return formatPublicPrice(amount, this.currencySymbol());
  }

  public retry(): void {
    const num = this.orderNumber();
    if (num) {
      this.fetchOrderFromApi(num);
    }
  }

  public copyOrderNumber(): void {
    if (!this.isBrowser) return;
    const value = this.order()?.orderNumber || this.orderNumber();
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      return;
    }

    navigator.clipboard
      .writeText(value)
      .then(() => {
        this.orderNumberCopied.set(true);
        setTimeout(() => this.orderNumberCopied.set(false), 2500);
      })
      .catch(() => undefined);
  }

  public onImageError(productId: string): void {
    this.failedImageIds.update((map) => ({ ...map, [productId]: true }));
  }

  private resolveOrder(orderNumber: string): void {
    this.order.set(null);
    this.notFound.set(false);
    this.error.set(null);

    if (!orderNumber) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }

    if (!this.isBrowser) {
      this.loading.set(true);
      return;
    }

    const stateOrder = this.readOrderFromHistoryState();
    if (stateOrder && stateOrder.orderNumber === orderNumber) {
      this.order.set(stateOrder);
      this.loading.set(false);
      return;
    }

    this.fetchOrderFromApi(orderNumber);
  }

  private fetchOrderFromApi(orderNumber: string): void {
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set(null);

    this.cartService
      .getOrderByNumber(orderNumber)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => {
          this.order.set(summary);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          if (err instanceof HttpErrorResponse && (err.status === 404 || err.status === 403)) {
            this.notFound.set(true);
            return;
          }
          this.error.set('No pudimos recuperar los detalles del pedido en este momento.');
        },
      });
  }

  private readOrderFromHistoryState(): PublicOrderSummary | null {
    if (!this.isBrowser || typeof history === 'undefined') {
      return null;
    }
    const state = history.state as { order?: PublicOrderSummary } | null;
    if (state?.order && typeof state.order.orderNumber === 'string') {
      return state.order;
    }
    return null;
  }
}
