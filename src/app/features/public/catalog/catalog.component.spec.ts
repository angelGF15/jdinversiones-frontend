import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID, TransferState, provideZonelessChangeDetection } from '@angular/core';
import { ActivatedRoute, Params, Router, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { CatalogComponent } from './catalog.component';
import { PublicCatalogService } from '../../../core/services/public-catalog/public-catalog.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { ConfigService } from '../../../core/services/config/config.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import {
  PublicBrand,
  PublicCategory,
  PublicProductsListResponse,
} from '../../../core/models/public-catalog.models';

describe('CatalogComponent', () => {
  let fixture: ComponentFixture<CatalogComponent>;
  let component: CatalogComponent;
  let catalogSpy: jasmine.SpyObj<PublicCatalogService>;
  let seoSpy: jasmine.SpyObj<SeoService>;
  let router: Router;
  let queryParams$: BehaviorSubject<Params>;

  const mockCategories: PublicCategory[] = [
    {
      id: 'c-1',
      name: 'Smartphones',
      slug: 'smartphones',
      description: null,
      parentId: null,
      parentName: null,
      parentSlug: null,
      imageUrl: null,
      displayOrder: 1,
      activeProductsCount: 10,
    },
    {
      id: 'c-2',
      name: 'Accesorios',
      slug: 'accesorios',
      description: null,
      parentId: null,
      parentName: null,
      parentSlug: null,
      imageUrl: null,
      displayOrder: 2,
      activeProductsCount: 5,
    },
  ];

  const mockBrands: PublicBrand[] = [
    { id: 'b-1', name: 'Apple', slug: 'apple', logoUrl: null, activeProductsCount: 6 },
    { id: 'b-2', name: 'Samsung', slug: 'samsung', logoUrl: null, activeProductsCount: 4 },
  ];

  const mockListResponse: PublicProductsListResponse = {
    items: [
      {
        id: 'p-1',
        sku: 'IPH-15',
        name: 'iPhone 15 128GB',
        slug: 'iphone-15-128gb',
        shortDescription: 'Pantalla Super Retina XDR.',
        price: 21500,
        isFeatured: true,
        categoryId: 'c-1',
        categoryName: 'Smartphones',
        categorySlug: 'smartphones',
        brandId: 'b-1',
        brandName: 'Apple',
        brandSlug: 'apple',
        primaryImageUrl: null,
        secondaryImageUrl: null,
        stockAvailable: 5,
        availabilityStatus: 'in_stock',
        createdAt: '2026-01-12T00:00:00Z',
      },
    ],
    meta: {
      page: 1,
      limit: 12,
      total: 1,
      totalPages: 1,
      minCatalogPrice: 500,
      maxCatalogPrice: 35000,
    },
    currency: { code: 'HNL', symbol: 'L' },
  };

  function setup(initialQuery: Params = {}, listObs = of(mockListResponse)) {
    queryParams$ = new BehaviorSubject<Params>(initialQuery);

    catalogSpy = jasmine.createSpyObj('PublicCatalogService', [
      'getProducts',
      'getCategories',
      'getBrands',
    ]);
    catalogSpy.getProducts.and.returnValue(listObs);
    catalogSpy.getCategories.and.returnValue(of(mockCategories));
    catalogSpy.getBrands.and.returnValue(of(mockBrands));

    const configSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configSpy.getPublicBranding.and.returnValue(of({} as never));

    seoSpy = jasmine.createSpyObj('SeoService', ['updateTags', 'setProductJsonLd', 'clearJsonLd']);

    TestBed.configureTestingModule({
      imports: [CatalogComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BrandingService,
        { provide: PublicCatalogService, useValue: catalogSpy },
        { provide: ConfigService, useValue: configSpy },
        { provide: SeoService, useValue: seoSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParams: queryParams$.asObservable(),
          },
        },
        { provide: PLATFORM_ID, useValue: 'browser' },
        TransferState,
      ],
    });

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(CatalogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe sincronizar queryParams iniciales con la consulta al backend y renderizar chips activos', () => {
    setup({
      q: 'iphone',
      category: 'smartphones',
      brands: 'apple,samsung',
      minPrice: '5000',
      maxPrice: '30000',
      inStock: 'true',
      sort: 'price_asc',
      page: '2',
    });

    expect(catalogSpy.getProducts).toHaveBeenCalledWith(
      jasmine.objectContaining({
        search: 'iphone',
        category: 'smartphones',
        brands: ['apple', 'samsung'],
        minPrice: 5000,
        maxPrice: 30000,
        inStockOnly: true,
        sort: 'price_asc',
        page: 2,
      })
    );

    const chips = component.activeChips();
    expect(chips.length).toBe(6); // q + category + 2 brands + price + inStock
    expect(seoSpy.updateTags).toHaveBeenCalledWith(
      jasmine.objectContaining({
        title: 'iphone en Smartphones',
        path: '/catalogo',
      })
    );
  });

  it('debe actualizar la URL al cambiar filtros y reiniciar página a 1', () => {
    setup({ page: '3' });
    const navSpy = spyOn(router, 'navigate');

    component.toggleBrand('apple');
    expect(navSpy).toHaveBeenCalledWith([], {
      relativeTo: jasmine.anything(),
      queryParams: { brands: 'apple' },
    });

    component.onSortChange('price_desc');
    expect(navSpy).toHaveBeenCalledWith([], {
      relativeTo: jasmine.anything(),
      queryParams: { sort: 'price_desc' },
    });
  });

  it('debe validar rango de precios cuando mínimo supera máximo', () => {
    setup();
    const navSpy = spyOn(router, 'navigate');

    component.minPriceInput.set('20000');
    component.maxPriceInput.set('5000');
    component.applyPriceRange();

    expect(component.priceRangeError()).toContain('mínimo no puede ser mayor');
    expect(navSpy).not.toHaveBeenCalled();

    component.maxPriceInput.set('25000');
    component.applyPriceRange();

    expect(component.priceRangeError()).toBeNull();
    expect(navSpy).toHaveBeenCalledWith([], {
      relativeTo: jasmine.anything(),
      queryParams: { minPrice: '20000', maxPrice: '25000' },
    });
  });

  it('debe aplicar debounce de 300ms al escribir búsqueda', (done) => {
    setup();
    const navSpy = spyOn(router, 'navigate');

    component.onSearchModelChange('galaxy');
    expect(navSpy).not.toHaveBeenCalled();

    setTimeout(() => {
      expect(navSpy).toHaveBeenCalledWith([], {
        relativeTo: jasmine.anything(),
        queryParams: { q: 'galaxy' },
      });
      done();
    }, 360);
  });

  it('debe abrir y cerrar el drawer móvil accesible con botón y tecla Escape', () => {
    setup();
    expect(component.mobileFiltersOpen()).toBeFalse();

    component.openMobileFilters();
    fixture.detectChanges();
    expect(component.mobileFiltersOpen()).toBeTrue();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"][aria-modal="true"]');
    expect(dialog).toBeTruthy();

    component.onEscapeKey();
    fixture.detectChanges();
    expect(component.mobileFiltersOpen()).toBeFalse();
  });

  it('debe mostrar estado vacío accionable cuando no hay resultados y restablecer filtros', () => {
    setup(
      { q: 'inexistente' },
      of({
        items: [],
        meta: {
          page: 1,
          limit: 12,
          total: 0,
          totalPages: 0,
          minCatalogPrice: null,
          maxCatalogPrice: null,
        },
        currency: { code: 'HNL', symbol: 'L' },
      })
    );

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('No encontramos productos con esos filtros');

    const navSpy = spyOn(router, 'navigate');
    component.resetAllFilters();
    expect(navSpy).toHaveBeenCalledWith([], {
      relativeTo: jasmine.anything(),
      queryParams: {},
    });
  });

  it('debe mostrar mensaje de error y reintentar al fallar getProducts', () => {
    setup({}, throwError(() => new Error('Backend down')));

    expect(component.error()).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Error al cargar productos');

    catalogSpy.getProducts.and.returnValue(of(mockListResponse));
    component.retry();
    fixture.detectChanges();

    expect(component.error()).toBeNull();
    expect(component.items().length).toBe(1);
  });
});
