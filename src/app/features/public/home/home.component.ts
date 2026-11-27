import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import {
  PublicBrand,
  PublicCategory,
  PublicCurrencyInfo,
  PublicHomeResponse,
  PublicProductCard,
} from '../../../core/models/public-catalog.models';
import {
  PublicCatalogService,
  buildWhatsAppUrl,
  formatPublicPrice,
} from '../../../core/services/public-catalog/public-catalog.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import { ProductCardComponent } from '../components/product-card/product-card.component';
import { StockBadgeComponent } from '../components/stock-badge/stock-badge.component';

export type HomeBentoTile =
  | {
      kind: 'product';
      key: string;
      product: PublicProductCard;
      variant: 'bento-featured' | 'standard';
      spanClass: string;
    }
  | {
      kind: 'category';
      key: string;
      category: PublicCategory;
      accent: 'primary' | 'dark';
      spanClass: string;
    };

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatIconModule,
    ProductCardComponent,
    StockBadgeComponent,
  ],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  private readonly catalogService = inject(PublicCatalogService);
  public readonly branding = inject(BrandingService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  public readonly loading = signal(true);
  public readonly error = signal<string | null>(null);
  public readonly homeData = signal<PublicHomeResponse | null>(null);
  public readonly heroImgError = signal(false);

  public readonly featuredProducts = computed<PublicProductCard[]>(
    () => this.homeData()?.featuredProducts ?? []
  );

  public readonly categories = computed<PublicCategory[]>(
    () => this.homeData()?.categories ?? []
  );

  public readonly brands = computed<PublicBrand[]>(
    () => this.homeData()?.brands ?? []
  );

  public readonly currency = computed<PublicCurrencyInfo>(
    () =>
      this.homeData()?.currency ?? {
        code: this.branding.currencyCode(),
        symbol: this.branding.currencySymbol(),
      }
  );

  public readonly heroProduct = computed<PublicProductCard | null>(
    () => this.featuredProducts()[0] ?? null
  );

  public readonly heroProductPrice = computed(() => {
    const product = this.heroProduct();
    return product ? formatPublicPrice(product.price, this.currency().symbol) : '';
  });

  public readonly whatsappUrl = computed(() =>
    buildWhatsAppUrl(
      this.branding.contact()?.whatsapp,
      `Hola ${this.branding.companyName()}, vi su tienda en línea y me gustaría recibir asesoría sobre productos disponibles.`
    )
  );

  public readonly spotlightCategories = computed<PublicCategory[]>(() => {
    const all = this.categories();
    const withStock = all.filter((c) => c.activeProductsCount > 0);
    const pool = withStock.length > 0 ? withStock : all;
    return pool.slice(0, 2);
  });

  public readonly bentoTiles = computed<HomeBentoTile[]>(() => {
    const products = this.featuredProducts();
    const spotlights = this.spotlightCategories();
    const tiles: HomeBentoTile[] = [];

    if (products.length === 0) {
      spotlights.forEach((category, idx) => {
        tiles.push({
          kind: 'category',
          key: `cat-${category.id}`,
          category,
          accent: idx === 0 ? 'primary' : 'dark',
          spanClass: 'sm:col-span-1 lg:col-span-2',
        });
      });
      return tiles;
    }

    // Primer producto destacado ocupa bloque 2×2 protagonista en desktop
    tiles.push({
      kind: 'product',
      key: `prod-${products[0].id}`,
      product: products[0],
      variant: 'bento-featured',
      spanClass: 'sm:col-span-2 lg:col-span-2 lg:row-span-2',
    });

    const rest = products.slice(1);

    // Intercalamos productos destacados 1×1 con hasta 2 tiles spotlight de categorías activas
    if (rest[0]) {
      tiles.push({
        kind: 'product',
        key: `prod-${rest[0].id}`,
        product: rest[0],
        variant: 'standard',
        spanClass: '',
      });
    }

    if (spotlights[0]) {
      tiles.push({
        kind: 'category',
        key: `cat-${spotlights[0].id}`,
        category: spotlights[0],
        accent: 'primary',
        spanClass: '',
      });
    }

    if (rest[1]) {
      tiles.push({
        kind: 'product',
        key: `prod-${rest[1].id}`,
        product: rest[1],
        variant: 'standard',
        spanClass: '',
      });
    }

    if (rest[2]) {
      tiles.push({
        kind: 'product',
        key: `prod-${rest[2].id}`,
        product: rest[2],
        variant: 'standard',
        spanClass: '',
      });
    }

    if (rest[3]) {
      tiles.push({
        kind: 'product',
        key: `prod-${rest[3].id}`,
        product: rest[3],
        variant: 'standard',
        spanClass: '',
      });
    }

    if (spotlights[1]) {
      tiles.push({
        kind: 'category',
        key: `cat-${spotlights[1].id}`,
        category: spotlights[1],
        accent: 'dark',
        spanClass: '',
      });
    }

    for (let i = 4; i < rest.length; i++) {
      tiles.push({
        kind: 'product',
        key: `prod-${rest[i].id}`,
        product: rest[i],
        variant: 'standard',
        spanClass: '',
      });
    }

    return tiles;
  });

  public readonly hasCorporateLinks = computed(
    () =>
      Boolean(
        this.whatsappUrl() ||
          this.branding.social()?.facebookUrl ||
          this.branding.social()?.instagramUrl
      )
  );

  public readonly brandImageErrors = signal<Record<string, boolean>>({});
  public readonly categoryImageErrors = signal<Record<string, boolean>>({});

  constructor() {
    this.updateSeo();
    this.loadHome();
  }

  public loadHome(): void {
    this.loading.set(true);
    this.error.set(null);
    this.heroImgError.set(false);

    this.catalogService
      .getHome()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.homeData.set(response);
          this.loading.set(false);
          this.updateSeo(response.featuredProducts[0]?.primaryImageUrl ?? null);
        },
        error: () => {
          this.error.set(
            'No pudimos cargar el escaparate en este momento. Verifica tu conexión e intenta nuevamente.'
          );
          this.loading.set(false);
        },
      });
  }

  public onHeroImageError(): void {
    this.heroImgError.set(true);
  }

  public onBrandLogoError(brandId: string): void {
    this.brandImageErrors.update((map) => ({ ...map, [brandId]: true }));
  }

  public onCategoryImageError(categoryId: string): void {
    this.categoryImageErrors.update((map) => ({ ...map, [categoryId]: true }));
  }

  public getBrandInitials(name: string): string {
    const clean = name.trim();
    if (!clean) return 'JD';
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  private updateSeo(featuredImage: string | null = null): void {
    const companyName = this.branding.companyName();
    const tagline = this.branding.tagline();
    this.seo.updateTags({
      title: `${companyName} — ${tagline}`,
      description: this.branding.heroSubtitle() || this.branding.companyAbout(),
      image: featuredImage,
      path: '/',
      type: 'website',
    });
  }
}
