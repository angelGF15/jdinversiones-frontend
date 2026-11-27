import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  HostListener,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import {
  PublicProductAttribute,
  PublicProductCard,
  PublicProductDetail,
  PublicProductImage,
} from '../../../core/models/public-catalog.models';
import {
  PublicCatalogService,
  buildWhatsAppUrl,
  formatPublicPrice,
} from '../../../core/services/public-catalog/public-catalog.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import { CartService } from '../../../core/services/cart/cart.service';
import { StockBadgeComponent } from '../components/stock-badge/stock-badge.component';
import { ProductCardComponent } from '../components/product-card/product-card.component';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, StockBadgeComponent, ProductCardComponent],
  templateUrl: './product-detail.component.html',
  styleUrls: ['./product-detail.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly catalogService = inject(PublicCatalogService);
  public readonly branding = inject(BrandingService);
  private readonly seo = inject(SeoService);
  private readonly cartService = inject(CartService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly retryTrigger$ = new Subject<string>();
  private currentSlug = '';

  public readonly loading = signal(true);
  public readonly notFound = signal(false);
  public readonly error = signal<string | null>(null);
  public readonly product = signal<PublicProductDetail | null>(null);

  // Galería, Cantidad & Carrito
  public readonly selectedImageIndex = signal(0);
  public readonly failedImageIds = signal<Record<string, boolean>>({});
  public readonly quantity = signal(1);
  public readonly linkCopied = signal(false);
  public readonly addingToCart = signal(false);
  public readonly cartError = signal<string | null>(null);

  public readonly orderedImages = computed<PublicProductImage[]>(() => {
    const imgs = this.product()?.images ?? [];
    return [...imgs].sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return a.displayOrder - b.displayOrder;
    });
  });

  public readonly activeImage = computed<PublicProductImage | null>(() => {
    const imgs = this.orderedImages();
    if (imgs.length === 0) return null;
    const idx = Math.min(Math.max(this.selectedImageIndex(), 0), imgs.length - 1);
    return imgs[idx] ?? null;
  });

  public readonly orderedAttributes = computed<PublicProductAttribute[]>(() => {
    const attrs = this.product()?.attributes ?? [];
    return [...attrs].sort((a, b) => a.displayOrder - b.displayOrder);
  });

  public readonly relatedProducts = computed<PublicProductCard[]>(() =>
    (this.product()?.relatedProducts ?? []).slice(0, 4)
  );

  public readonly currencySymbol = computed(
    () => this.product()?.currency?.symbol || this.branding.currencySymbol()
  );

  public readonly currencyCode = computed(
    () => this.product()?.currency?.code || this.branding.currencyCode()
  );

  public readonly formattedUnitPrice = computed(() => {
    const p = this.product();
    return p ? formatPublicPrice(p.price, this.currencySymbol()) : '';
  });

  public readonly formattedSubtotal = computed(() => {
    const p = this.product();
    return p ? formatPublicPrice(p.price * this.quantity(), this.currencySymbol()) : '';
  });

  public readonly hasStock = computed(() => (this.product()?.stockAvailable ?? 0) > 0);

  public readonly canDecrement = computed(() => this.hasStock() && this.quantity() > 1);

  public readonly canIncrement = computed(() => {
    const p = this.product();
    return !!p && p.stockAvailable > 0 && this.quantity() < p.stockAvailable;
  });

  public readonly stockHelperText = computed(() => {
    const p = this.product();
    if (!p) return '';
    if (p.availabilityStatus === 'out_of_stock' || p.stockAvailable <= 0) {
      return 'Temporalmente agotado. Consúltanos por WhatsApp sobre próximo ingreso o reserva.';
    }
    if (p.availabilityStatus === 'low_stock') {
      return `Últimas ${p.stockAvailable} ${p.stockAvailable === 1 ? 'unidad disponible' : 'unidades disponibles'} para entrega inmediata.`;
    }
    return `Disponible en inventario (${p.stockAvailable} ${p.stockAvailable === 1 ? 'unidad' : 'unidades'}).`;
  });

  public readonly whatsappCtaLabel = computed(() =>
    this.hasStock() ? 'Pedir por WhatsApp' : 'Consultar disponibilidad por WhatsApp'
  );

  public readonly whatsappUrl = computed(() => {
    const p = this.product();
    if (!p) return null;

    const rawPhone = this.branding.contact()?.whatsapp;
    const productPath = `/productos/${p.slug}`;
    const origin = this.document.location?.origin;
    const fullUrl =
      origin && origin !== 'null' ? `${origin}${productPath}` : productPath;
    const unitPrice = formatPublicPrice(p.price, this.currencySymbol());

    if (p.stockAvailable > 0) {
      const qty = this.quantity();
      const subtotal = formatPublicPrice(p.price * qty, this.currencySymbol());
      const message =
        qty > 1
          ? `Hola ${this.branding.companyName()}, quiero pedir ${qty} unidades de "${p.name}" (SKU: ${p.sku}). Precio unitario: ${unitPrice}, subtotal: ${subtotal}. Enlace: ${fullUrl}`
          : `Hola ${this.branding.companyName()}, quiero pedir "${p.name}" (SKU: ${p.sku}), cantidad: 1, precio: ${unitPrice}. Enlace: ${fullUrl}`;
      return buildWhatsAppUrl(rawPhone, message);
    }

    const restockMessage = `Hola ${this.branding.companyName()}, quiero consultar disponibilidad o próximo ingreso de "${p.name}" (SKU: ${p.sku}, precio ref. ${unitPrice}). Enlace: ${fullUrl}`;
    return buildWhatsAppUrl(rawPhone, restockMessage);
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.seo.clearJsonLd();
    });

    this.retryTrigger$
      .pipe(
        switchMap((slug) => this.fetchProduct(slug)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();

    this.route.paramMap
      .pipe(
        map((params) => (params.get('slug') ?? '').trim()),
        distinctUntilChanged(),
        tap((slug) => {
          this.currentSlug = slug;
          this.selectedImageIndex.set(0);
          this.failedImageIds.set({});
          this.quantity.set(1);
          this.linkCopied.set(false);
          this.addingToCart.set(false);
          this.cartError.set(null);
          if (this.isBrowser) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }),
        switchMap((slug) => this.fetchProduct(slug)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();
  }

  @HostListener('window:keydown', ['$event'])
  public onWindowKeydown(event: KeyboardEvent): void {
    const imgs = this.orderedImages();
    if (imgs.length <= 1) return;

    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.previousImage();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.nextImage();
    }
  }

  public selectImage(index: number): void {
    const imgs = this.orderedImages();
    if (index >= 0 && index < imgs.length) {
      this.selectedImageIndex.set(index);
    }
  }

  public previousImage(): void {
    const count = this.orderedImages().length;
    if (count <= 1) return;
    this.selectedImageIndex.update((idx) => (idx - 1 + count) % count);
  }

  public nextImage(): void {
    const count = this.orderedImages().length;
    if (count <= 1) return;
    this.selectedImageIndex.update((idx) => (idx + 1) % count);
  }

  public onImageError(imageId: string): void {
    this.failedImageIds.update((map) => ({ ...map, [imageId]: true }));
  }

  public decrementQuantity(): void {
    if (!this.canDecrement()) return;
    this.quantity.update((q) => Math.max(1, q - 1));
  }

  public incrementQuantity(): void {
    const max = this.product()?.stockAvailable ?? 0;
    if (!this.canIncrement() || max <= 0) return;
    this.quantity.update((q) => Math.min(max, q + 1));
  }

  public addToCart(): void {
    const p = this.product();
    if (!p || !this.hasStock() || this.addingToCart()) return;

    this.cartError.set(null);
    this.addingToCart.set(true);

    this.cartService
      .addItem(p.id, this.quantity())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.addingToCart.set(false);
          this.cartService.openDrawer();
        },
        error: (err: unknown) => {
          this.addingToCart.set(false);
          this.cartError.set(this.extractCartError(err));
        },
      });
  }

  private extractCartError(err: unknown): string {
    if (err instanceof HttpErrorResponse && err.error?.message) {
      return Array.isArray(err.error.message)
        ? err.error.message.join(' · ')
        : String(err.error.message);
    }
    return 'No pudimos agregar este producto al carrito. Verifica el stock disponible e intenta nuevamente.';
  }

  public copyProductLink(): void {
    if (!this.isBrowser) return;
    const url = this.document.location?.href;
    if (!url || !navigator.clipboard) return;

    navigator.clipboard
      .writeText(url)
      .then(() => {
        this.linkCopied.set(true);
        setTimeout(() => this.linkCopied.set(false), 2500);
      })
      .catch(() => {
        // Ignorar si el navegador bloquea el portapapeles
      });
  }

  public retry(): void {
    if (this.currentSlug) {
      this.retryTrigger$.next(this.currentSlug);
    }
  }

  private fetchProduct(slug: string) {
    if (!slug) {
      this.loading.set(false);
      this.notFound.set(true);
      this.product.set(null);
      this.seo.clearJsonLd();
      this.seo.updateTags({
        title: 'Producto no encontrado',
        description: 'El producto solicitado no está disponible en nuestro catálogo.',
        noIndex: true,
      });
      return of(null);
    }

    this.loading.set(true);
    this.notFound.set(false);
    this.error.set(null);

    return this.catalogService.getProductBySlug(slug).pipe(
      tap((detail) => {
        this.product.set(detail);
        this.selectedImageIndex.set(0);
        this.quantity.set(1);
        this.loading.set(false);
        this.applyProductSeo(detail);
      }),
      catchError((err: unknown) => {
        this.product.set(null);
        this.loading.set(false);
        this.seo.clearJsonLd();

        if (err instanceof HttpErrorResponse && err.status === 404) {
          this.notFound.set(true);
          this.seo.updateTags({
            title: 'Producto no encontrado',
            description: 'Este producto no está disponible o fue retirado del catálogo.',
            path: `/productos/${slug}`,
            noIndex: true,
          });
        } else {
          this.error.set(
            'No pudimos cargar la información de este producto. Verifica tu conexión e intenta nuevamente.'
          );
        }
        return of(null);
      })
    );
  }

  private applyProductSeo(detail: PublicProductDetail): void {
    const primaryImage =
      detail.images.find((img) => img.isPrimary)?.imageUrl ?? detail.images[0]?.imageUrl ?? null;
    const description =
      detail.metaDescription?.trim() ||
      detail.shortDescription?.trim() ||
      detail.description?.trim().slice(0, 160) ||
      `${detail.name} disponible en ${this.branding.companyName()}.`;

    const path = `/productos/${detail.slug}`;
    const origin = this.document.location?.origin;
    const fullUrl = origin && origin !== 'null' ? `${origin}${path}` : path;

    this.seo.updateTags({
      title: detail.metaTitle?.trim() || detail.name,
      description,
      image: primaryImage,
      path,
      type: 'product',
    });

    this.seo.setProductJsonLd({
      name: detail.name,
      description,
      sku: detail.sku,
      image: primaryImage,
      brandName: detail.brandName,
      price: detail.price,
      currencyCode: detail.currency?.code || this.branding.currencyCode(),
      availabilityStatus: detail.availabilityStatus,
      url: fullUrl,
    });
  }
}
