import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Params, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  of,
  switchMap,
  tap,
} from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import {
  PublicBrand,
  PublicCategory,
  PublicCurrencyInfo,
  PublicProductCard,
  PublicProductsMeta,
  PublicProductsQuery,
  PublicSortOption,
} from '../../../core/models/public-catalog.models';
import {
  PublicCatalogService,
  formatPublicPrice,
} from '../../../core/services/public-catalog/public-catalog.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import { ProductCardComponent } from '../components/product-card/product-card.component';

export interface CatalogFilterState {
  q: string;
  category: string;
  brands: string[];
  minPrice: number | null;
  maxPrice: number | null;
  inStockOnly: boolean;
  sort: PublicSortOption;
  page: number;
}

export interface ActiveFilterChip {
  key: string;
  label: string;
  type: 'q' | 'category' | 'brand' | 'price' | 'inStock';
  value?: string;
}

const VALID_SORT_OPTIONS: readonly PublicSortOption[] = [
  'newest',
  'featured',
  'price_asc',
  'price_desc',
  'name_asc',
];

const DEFAULT_PAGE_LIMIT = 12;

@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, MatIconModule, ProductCardComponent],
  templateUrl: './catalog.component.html',
  styleUrls: ['./catalog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogComponent {
  private readonly catalogService = inject(PublicCatalogService);
  private readonly branding = inject(BrandingService);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly searchInput$ = new Subject<string>();
  private readonly reloadTrigger$ = new Subject<void>();

  public readonly sortOptions: ReadonlyArray<{ value: PublicSortOption; label: string }> = [
    { value: 'newest', label: 'Más recientes' },
    { value: 'featured', label: 'Destacados' },
    { value: 'price_asc', label: 'Precio: menor a mayor' },
    { value: 'price_desc', label: 'Precio: mayor a menor' },
    { value: 'name_asc', label: 'Nombre: A–Z' },
  ];

  public readonly filters = signal<CatalogFilterState>({
    q: '',
    category: '',
    brands: [],
    minPrice: null,
    maxPrice: null,
    inStockOnly: false,
    sort: 'newest',
    page: 1,
  });

  // Inputs controlados locales (sincronizados desde URL)
  public readonly searchInput = signal('');
  public readonly minPriceInput = signal('');
  public readonly maxPriceInput = signal('');
  public readonly priceRangeError = signal<string | null>(null);

  // Estado de datos
  public readonly loading = signal(true);
  public readonly error = signal<string | null>(null);
  public readonly items = signal<PublicProductCard[]>([]);
  public readonly meta = signal<PublicProductsMeta>({
    page: 1,
    limit: DEFAULT_PAGE_LIMIT,
    total: 0,
    totalPages: 0,
    minCatalogPrice: null,
    maxCatalogPrice: null,
  });
  public readonly currency = signal<PublicCurrencyInfo>({
    code: this.branding.currencyCode(),
    symbol: this.branding.currencySymbol(),
  });

  public readonly categories = signal<PublicCategory[]>([]);
  public readonly brands = signal<PublicBrand[]>([]);

  // Drawer lateral móvil
  public readonly mobileFiltersOpen = signal(false);

  public readonly activeCategoryObj = computed(() => {
    const slug = this.filters().category;
    if (!slug) return null;
    return this.categories().find((c) => c.slug === slug) ?? null;
  });

  public readonly pageHeading = computed(() => {
    const cat = this.activeCategoryObj();
    if (cat) return cat.name;
    const q = this.filters().q;
    if (q) return `Resultados para "${q}"`;
    return 'Catálogo de productos';
  });

  public readonly activeChips = computed<ActiveFilterChip[]>(() => {
    const f = this.filters();
    const chips: ActiveFilterChip[] = [];

    if (f.q) {
      chips.push({ key: 'q', label: `Búsqueda: ${f.q}`, type: 'q' });
    }

    if (f.category) {
      const cat = this.categories().find((c) => c.slug === f.category);
      chips.push({
        key: `cat-${f.category}`,
        label: `Categoría: ${cat?.name ?? f.category}`,
        type: 'category',
      });
    }

    for (const slug of f.brands) {
      const brand = this.brands().find((b) => b.slug === slug);
      chips.push({
        key: `brand-${slug}`,
        label: `Marca: ${brand?.name ?? slug}`,
        type: 'brand',
        value: slug,
      });
    }

    if (f.minPrice !== null || f.maxPrice !== null) {
      const sym = this.currency().symbol;
      let label: string;
      if (f.minPrice !== null && f.maxPrice !== null) {
        label = `Precio: ${formatPublicPrice(f.minPrice, sym)} – ${formatPublicPrice(f.maxPrice, sym)}`;
      } else if (f.minPrice !== null) {
        label = `Desde ${formatPublicPrice(f.minPrice, sym)}`;
      } else {
        label = `Hasta ${formatPublicPrice(f.maxPrice!, sym)}`;
      }
      chips.push({ key: 'price', label, type: 'price' });
    }

    if (f.inStockOnly) {
      chips.push({ key: 'inStock', label: 'Solo disponibles', type: 'inStock' });
    }

    return chips;
  });

  public readonly activeFiltersCount = computed(() => this.activeChips().length);

  public readonly catalogPriceRangeLabel = computed(() => {
    const m = this.meta();
    const sym = this.currency().symbol;
    if (m.minCatalogPrice === null || m.maxCatalogPrice === null) {
      return null;
    }
    return `${formatPublicPrice(m.minCatalogPrice, sym)} – ${formatPublicPrice(m.maxCatalogPrice, sym)}`;
  });

  public readonly visiblePages = computed<Array<number | 'ellipsis'>>(() => {
    const total = this.meta().totalPages;
    const current = this.meta().page;
    if (total <= 1) return [];
    if (total <= 7) {
      return Array.from({ length: total }, (_, idx) => idx + 1);
    }

    const pages: Array<number | 'ellipsis'> = [1];
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);

    if (start > 2) pages.push('ellipsis');
    for (let p = start; p <= end; p++) {
      pages.push(p);
    }
    if (end < total - 1) pages.push('ellipsis');
    pages.push(total);
    return pages;
  });

  constructor() {
    this.loadFacets();

    // Debounce de 300ms para input de búsqueda
    this.searchInput$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((term) => {
        const trimmed = term.trim();
        if (trimmed !== this.filters().q) {
          this.updateUrlQuery({ q: trimmed, page: 1 });
        }
      });

    // Reintento manual
    this.reloadTrigger$
      .pipe(
        switchMap(() => this.fetchProducts(this.filters())),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();

    // Sincronización bidireccional desde URL -> estado + petición HTTP
    this.route.queryParams
      .pipe(
        tap((params) => {
          const parsed = this.parseQueryParams(params);
          this.filters.set(parsed);
          this.searchInput.set(parsed.q);
          this.minPriceInput.set(parsed.minPrice !== null ? String(parsed.minPrice) : '');
          this.maxPriceInput.set(parsed.maxPrice !== null ? String(parsed.maxPrice) : '');
          this.priceRangeError.set(null);
          this.updateSeo(parsed);
        }),
        switchMap(() => this.fetchProducts(this.filters())),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();
  }

  @HostListener('document:keydown.escape')
  public onEscapeKey(): void {
    if (this.mobileFiltersOpen()) {
      this.closeMobileFilters();
    }
  }

  public openMobileFilters(): void {
    this.mobileFiltersOpen.set(true);
  }

  public closeMobileFilters(): void {
    this.mobileFiltersOpen.set(false);
  }

  public onSearchModelChange(value: string): void {
    this.searchInput.set(value);
    this.searchInput$.next(value);
  }

  public onSearchSubmit(): void {
    const trimmed = this.searchInput().trim();
    this.updateUrlQuery({ q: trimmed, page: 1 });
  }

  public clearSearch(): void {
    this.searchInput.set('');
    this.updateUrlQuery({ q: '', page: 1 });
  }

  public selectCategory(slug: string): void {
    const next = this.filters().category === slug ? '' : slug;
    this.updateUrlQuery({ category: next, page: 1 });
  }

  public toggleBrand(slug: string): void {
    const current = this.filters().brands;
    const exists = current.includes(slug);
    const next = exists ? current.filter((b) => b !== slug) : [...current, slug];
    this.updateUrlQuery({ brands: next, page: 1 });
  }

  public isBrandSelected(slug: string): boolean {
    return this.filters().brands.includes(slug);
  }

  public applyPriceRange(): void {
    const min = this.parseOptionalNumber(this.minPriceInput());
    const max = this.parseOptionalNumber(this.maxPriceInput());

    if (min !== null && max !== null && min > max) {
      this.priceRangeError.set('El precio mínimo no puede ser mayor al máximo.');
      return;
    }

    this.priceRangeError.set(null);
    this.updateUrlQuery({ minPrice: min, maxPrice: max, page: 1 });
  }

  public toggleInStockOnly(checked: boolean): void {
    this.updateUrlQuery({ inStockOnly: checked, page: 1 });
  }

  public onSortChange(sort: string): void {
    const valid = VALID_SORT_OPTIONS.includes(sort as PublicSortOption)
      ? (sort as PublicSortOption)
      : 'newest';
    this.updateUrlQuery({ sort: valid, page: 1 });
  }

  public goToPage(page: number): void {
    const total = this.meta().totalPages;
    if (page < 1 || (total > 0 && page > total) || page === this.filters().page) {
      return;
    }
    this.updateUrlQuery({ page });
    if (this.isBrowser) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  public removeChip(chip: ActiveFilterChip): void {
    switch (chip.type) {
      case 'q':
        this.clearSearch();
        break;
      case 'category':
        this.updateUrlQuery({ category: '', page: 1 });
        break;
      case 'brand':
        if (chip.value) {
          this.updateUrlQuery({
            brands: this.filters().brands.filter((b) => b !== chip.value),
            page: 1,
          });
        }
        break;
      case 'price':
        this.minPriceInput.set('');
        this.maxPriceInput.set('');
        this.priceRangeError.set(null);
        this.updateUrlQuery({ minPrice: null, maxPrice: null, page: 1 });
        break;
      case 'inStock':
        this.updateUrlQuery({ inStockOnly: false, page: 1 });
        break;
    }
  }

  public resetAllFilters(): void {
    this.searchInput.set('');
    this.minPriceInput.set('');
    this.maxPriceInput.set('');
    this.priceRangeError.set(null);
    this.mobileFiltersOpen.set(false);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {},
    });
  }

  public retry(): void {
    this.reloadTrigger$.next();
  }

  private loadFacets(): void {
    this.catalogService
      .getCategories()
      .pipe(
        catchError(() => of([] as PublicCategory[])),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((cats) => {
        this.categories.set(cats);
        this.updateSeo(this.filters());
      });

    this.catalogService
      .getBrands()
      .pipe(
        catchError(() => of([] as PublicBrand[])),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((brandList) => {
        this.brands.set(brandList);
      });
  }

  private fetchProducts(state: CatalogFilterState) {
    this.loading.set(true);
    this.error.set(null);

    const query: PublicProductsQuery = {
      search: state.q || undefined,
      category: state.category || undefined,
      brands: state.brands.length > 0 ? state.brands : undefined,
      minPrice: state.minPrice,
      maxPrice: state.maxPrice,
      inStockOnly: state.inStockOnly ? true : undefined,
      sort: state.sort,
      page: state.page,
      limit: DEFAULT_PAGE_LIMIT,
    };

    return this.catalogService.getProducts(query).pipe(
      tap((response) => {
        this.items.set(response.items);
        this.meta.set(response.meta);
        if (response.currency) {
          this.currency.set(response.currency);
        }
        this.loading.set(false);
      }),
      catchError(() => {
        this.error.set(
          'No pudimos cargar el catálogo en este momento. Verifica tu conexión e intenta de nuevo.'
        );
        this.loading.set(false);
        return of(null);
      })
    );
  }

  private parseQueryParams(params: Params): CatalogFilterState {
    const q = typeof params['q'] === 'string' ? params['q'].trim() : '';
    const category = typeof params['category'] === 'string' ? params['category'].trim() : '';

    const rawBrands = typeof params['brands'] === 'string' ? params['brands'] : '';
    const brands = Array.from(
      new Set(
        rawBrands
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );

    const minPrice = this.parseOptionalNumber(params['minPrice']);
    const maxPrice = this.parseOptionalNumber(params['maxPrice']);
    const inStockOnly = params['inStock'] === 'true';

    const rawSort = typeof params['sort'] === 'string' ? params['sort'] : 'newest';
    const sort: PublicSortOption = VALID_SORT_OPTIONS.includes(rawSort as PublicSortOption)
      ? (rawSort as PublicSortOption)
      : 'newest';

    const parsedPage = Number.parseInt(String(params['page'] ?? '1'), 10);
    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

    return {
      q,
      category,
      brands,
      minPrice,
      maxPrice,
      inStockOnly,
      sort,
      page,
    };
  }

  private parseOptionalNumber(raw: unknown): number | null {
    if (raw === null || raw === undefined || raw === '') return null;
    const num = Number(String(raw).trim());
    if (!Number.isFinite(num) || num < 0) return null;
    return num;
  }

  private updateUrlQuery(patch: Partial<CatalogFilterState>): void {
    const next: CatalogFilterState = {
      ...this.filters(),
      ...patch,
    };

    const queryParams: Params = {};
    if (next.q) queryParams['q'] = next.q;
    if (next.category) queryParams['category'] = next.category;
    if (next.brands.length > 0) queryParams['brands'] = next.brands.join(',');
    if (next.minPrice !== null) queryParams['minPrice'] = String(next.minPrice);
    if (next.maxPrice !== null) queryParams['maxPrice'] = String(next.maxPrice);
    if (next.inStockOnly) queryParams['inStock'] = 'true';
    if (next.sort && next.sort !== 'newest') queryParams['sort'] = next.sort;
    if (next.page > 1) queryParams['page'] = String(next.page);

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
    });
  }

  private updateSeo(state: CatalogFilterState): void {
    const categoryName = state.category
      ? (this.categories().find((c) => c.slug === state.category)?.name ?? state.category)
      : null;

    let title = 'Catálogo de productos';
    let description = `Explora el catálogo actualizado de ${this.branding.companyName()} con inventario en tiempo real.`;

    if (state.q && categoryName) {
      title = `${state.q} en ${categoryName}`;
      description = `Resultados de búsqueda para "${state.q}" en la categoría ${categoryName}.`;
    } else if (state.q) {
      title = `Buscar "${state.q}" — Catálogo`;
      description = `Productos disponibles relacionados con "${state.q}" en ${this.branding.companyName()}.`;
    } else if (categoryName) {
      title = `${categoryName} — Catálogo`;
      description = `Explora dispositivos y accesorios en ${categoryName} con stock verificado en tiempo real.`;
    }

    this.seo.updateTags({
      title,
      description,
      path: '/catalogo',
      type: 'website',
    });
  }
}
