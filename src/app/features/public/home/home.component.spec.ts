import {
  ComponentFixture,
  DeferBlockBehavior,
  DeferBlockState,
  TestBed,
} from '@angular/core/testing';
import { PLATFORM_ID, TransferState, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { HomeComponent } from './home.component';
import { PublicCatalogService } from '../../../core/services/public-catalog/public-catalog.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { ConfigService } from '../../../core/services/config/config.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import { PublicBranding } from '../../../core/models/config.models';
import { PublicHomeResponse } from '../../../core/models/public-catalog.models';

describe('HomeComponent', () => {
  let fixture: ComponentFixture<HomeComponent>;
  let component: HomeComponent;
  let catalogSpy: jasmine.SpyObj<PublicCatalogService>;
  let configSpy: jasmine.SpyObj<ConfigService>;
  let seoSpy: jasmine.SpyObj<SeoService>;

  const mockBranding: PublicBranding = {
    brand: {
      name: 'JDinversiones',
      tagline: 'Tienda y Centro Técnico',
      logoUrl: null,
      primaryColor: '#032EDD',
    },
    contact: {
      email: 'ventas@jdinversiones.com',
      phone: '+504 2233-4455',
      whatsapp: '9988-7766',
    },
    social: {
      facebookUrl: 'https://facebook.com/jdinversiones',
      instagramUrl: 'https://instagram.com/jdinversiones',
    },
    storefront: {
      heroTitle: 'Tecnología móvil de primera línea',
      heroSubtitle: 'Inventario real con asesoría directa por WhatsApp.',
      heroCtaLabel: 'Explorar catálogo',
      about: 'Especialistas en smartphones y respaldo técnico en Honduras.',
      address: 'Tegucigalpa, Honduras',
    },
    currency: {
      code: 'HNL',
      symbol: 'L',
    },
  };

  const mockHomeResponse: PublicHomeResponse = {
    featuredProducts: [
      {
        id: 'p-1',
        sku: 'IPH-15-PRO',
        name: 'iPhone 15 Pro 256GB',
        slug: 'iphone-15-pro-256gb',
        shortDescription: 'Titanio natural con chip A17 Pro.',
        price: 28990,
        isFeatured: true,
        categoryId: 'cat-1',
        categoryName: 'Smartphones',
        categorySlug: 'smartphones',
        brandId: 'b-1',
        brandName: 'Apple',
        brandSlug: 'apple',
        primaryImageUrl: 'https://cdn.example.com/iphone15.jpg',
        secondaryImageUrl: null,
        stockAvailable: 8,
        availabilityStatus: 'in_stock',
        createdAt: '2026-01-10T00:00:00Z',
      },
      {
        id: 'p-2',
        sku: 'SAM-S24-U',
        name: 'Samsung Galaxy S24 Ultra',
        slug: 'samsung-galaxy-s24-ultra',
        shortDescription: 'Pantalla AMOLED y S-Pen integrado.',
        price: 26500,
        isFeatured: true,
        categoryId: 'cat-1',
        categoryName: 'Smartphones',
        categorySlug: 'smartphones',
        brandId: 'b-2',
        brandName: 'Samsung',
        brandSlug: 'samsung',
        primaryImageUrl: null,
        secondaryImageUrl: null,
        stockAvailable: 3,
        availabilityStatus: 'low_stock',
        createdAt: '2026-01-09T00:00:00Z',
      },
    ],
    categories: [
      {
        id: 'cat-1',
        name: 'Smartphones',
        slug: 'smartphones',
        description: 'Equipos nuevos y certificados.',
        parentId: null,
        parentName: null,
        parentSlug: null,
        imageUrl: null,
        displayOrder: 1,
        activeProductsCount: 14,
      },
      {
        id: 'cat-2',
        name: 'Accesorios',
        slug: 'accesorios',
        description: 'Cargadores, cables y protección.',
        parentId: null,
        parentName: null,
        parentSlug: null,
        imageUrl: null,
        displayOrder: 2,
        activeProductsCount: 9,
      },
    ],
    brands: [
      {
        id: 'b-1',
        name: 'Apple',
        slug: 'apple',
        logoUrl: 'https://cdn.example.com/apple.png',
        activeProductsCount: 7,
      },
      {
        id: 'b-2',
        name: 'Samsung Galaxy',
        slug: 'samsung',
        logoUrl: null,
        activeProductsCount: 5,
      },
    ],
    currency: {
      code: 'HNL',
      symbol: 'L',
    },
  };

  async function setup(homeObservable = of(mockHomeResponse)) {
    catalogSpy = jasmine.createSpyObj('PublicCatalogService', ['getHome']);
    catalogSpy.getHome.and.returnValue(homeObservable);

    configSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configSpy.getPublicBranding.and.returnValue(of(mockBranding));

    seoSpy = jasmine.createSpyObj('SeoService', ['updateTags', 'setProductJsonLd', 'clearJsonLd']);

    TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      imports: [HomeComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BrandingService,
        { provide: PublicCatalogService, useValue: catalogSpy },
        { provide: ConfigService, useValue: configSpy },
        { provide: SeoService, useValue: seoSpy },
        { provide: PLATFORM_ID, useValue: 'browser' },
        TransferState,
      ],
    });

    TestBed.inject(BrandingService).load().subscribe();
    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const deferBlocks = await fixture.getDeferBlocks();
    for (const block of deferBlocks) {
      await block.render(DeferBlockState.Complete);
    }
    fixture.detectChanges();
  }

  it('debe renderizar Split Hero con branding, showcase del primer destacado y actualizar SEO', async () => {
    await setup();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('h1')?.textContent).toContain('Tecnología móvil de primera línea');
    expect(el.textContent).toContain('Inventario real con asesoría directa por WhatsApp.');
    expect(el.textContent).toContain('Explorar catálogo');
    expect(el.textContent).toContain('iPhone 15 Pro 256GB');
    expect(el.textContent).toContain('L 28,990.00');

    const waLink = Array.from(el.querySelectorAll('a')).find((a) =>
      a.href.includes('https://wa.me/50499887766')
    );
    expect(waLink).toBeTruthy();

    expect(seoSpy.updateTags).toHaveBeenCalledWith(
      jasmine.objectContaining({
        path: '/',
        type: 'website',
        image: 'https://cdn.example.com/iphone15.jpg',
      })
    );
  });

  it('debe construir el Bento Grid combinando destacados con hasta 2 tiles spotlight de categorías', async () => {
    await setup();

    const tiles = component.bentoTiles();
    expect(tiles[0].kind).toBe('product');
    if (tiles[0].kind === 'product') {
      expect(tiles[0].variant).toBe('bento-featured');
      expect(tiles[0].spanClass).toContain('lg:col-span-2');
      expect(tiles[0].spanClass).toContain('lg:row-span-2');
    }

    const categoryTiles = tiles.filter((t) => t.kind === 'category');
    expect(categoryTiles.length).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('Smartphones');
    expect(fixture.nativeElement.textContent).toContain('Accesorios');
    expect(fixture.nativeElement.textContent).toContain('Samsung Galaxy S24 Ultra');
  });

  it('debe renderizar secciones diferidas de marcas e información corporativa', async () => {
    await setup();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.textContent).toContain('Marcas disponibles');
    expect(el.textContent).toContain('Apple');
    expect(el.textContent).toContain('Samsung Galaxy');
    expect(component.getBrandInitials('Samsung Galaxy')).toBe('SG');

    expect(el.textContent).toContain('Especialistas en smartphones y respaldo técnico en Honduras.');
    expect(el.textContent).toContain('Tegucigalpa, Honduras');
    expect(el.querySelector('a[aria-label="Visitar Facebook"]')).toBeTruthy();
    expect(el.querySelector('a[aria-label="Visitar Instagram"]')).toBeTruthy();
  });

  it('debe mostrar tarjeta editorial de respaldo en el hero si no hay productos destacados', async () => {
    await setup(
      of({
        featuredProducts: [],
        categories: mockHomeResponse.categories,
        brands: [],
        currency: { code: 'HNL', symbol: 'L' },
      })
    );

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Explora nuestro catálogo actualizado');
    expect(component.bentoTiles().length).toBe(2);
  });

  it('debe mostrar error y reintentar la carga al presionar Reintentar', async () => {
    await setup(throwError(() => new Error('Network error')));

    expect(component.error()).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Error al cargar productos destacados');

    catalogSpy.getHome.and.returnValue(of(mockHomeResponse));
    const retryBtn = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>
    ).find((b) => b.textContent?.includes('Reintentar'));

    expect(retryBtn).toBeTruthy();
    retryBtn?.click();
    fixture.detectChanges();

    expect(component.error()).toBeNull();
    expect(component.featuredProducts().length).toBe(2);
  });
});
