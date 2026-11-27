import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID, TransferState, provideZonelessChangeDetection, signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { RenderMode } from '@angular/ssr';
import { of } from 'rxjs';
import { routes } from '../../app.routes';
import { serverRoutes } from '../../app.routes.server';
import { authGuard, loggedInGuard } from '../../core/guards';
import { PublicCatalogService } from '../../core/services/public-catalog/public-catalog.service';
import { BrandingService } from '../../core/services/branding/branding.service';
import { ConfigService } from '../../core/services/config/config.service';
import { SeoService } from '../../core/services/seo/seo.service';
import { ThemeService } from '../../core/services/theme/theme.service';
import { CartService } from '../../core/services/cart/cart.service';

describe('Public Routing & SSR Configuration', () => {
  it('debe configurar la ruta raíz con PublicShellComponent y sus hijas públicas manteniendo login y admin', () => {
    const publicRoot = routes.find((r) => r.path === '');
    expect(publicRoot).toBeTruthy();
    expect(publicRoot?.loadComponent).toBeDefined();

    const childPaths = (publicRoot?.children ?? []).map((c) => c.path);
    expect(childPaths).toEqual([
      '',
      'catalogo',
      'productos/:slug',
      'carrito',
      'checkout',
      'pedido-confirmado/:orderNumber',
      'contacto',
    ]);

    const loginRoute = routes.find((r) => r.path === 'login');
    expect(loginRoute?.canActivate).toContain(loggedInGuard);

    const adminRoute = routes.find((r) => r.path === 'admin');
    expect(adminRoute?.canActivate).toContain(authGuard);
    expect((adminRoute?.children ?? []).length).toBeGreaterThan(0);

    const wildcard = routes[routes.length - 1];
    expect(wildcard.path).toBe('**');
    expect(wildcard.redirectTo).toBe('');
  });

  it('debe configurar RenderMode.Server para páginas SEO públicas y RenderMode.Client para carrito, checkout, confirmación, login y admin/**', () => {
    const modeByPath = new Map(serverRoutes.map((r) => [r.path, r.renderMode]));

    expect(modeByPath.get('')).toBe(RenderMode.Server);
    expect(modeByPath.get('catalogo')).toBe(RenderMode.Server);
    expect(modeByPath.get('productos/:slug')).toBe(RenderMode.Server);
    expect(modeByPath.get('contacto')).toBe(RenderMode.Server);
    expect(modeByPath.get('**')).toBe(RenderMode.Server);

    expect(modeByPath.get('carrito')).toBe(RenderMode.Client);
    expect(modeByPath.get('checkout')).toBe(RenderMode.Client);
    expect(modeByPath.get('pedido-confirmado/:orderNumber')).toBe(RenderMode.Client);
    expect(modeByPath.get('login')).toBe(RenderMode.Client);
    expect(modeByPath.get('admin/**')).toBe(RenderMode.Client);
  });

  it('debe navegar correctamente a todas las rutas públicas y redirigir rutas desconocidas a /', async () => {
    const catalogSpy = jasmine.createSpyObj('PublicCatalogService', [
      'getHome',
      'getProducts',
      'getProductBySlug',
      'getCategories',
      'getBrands',
    ]);
    catalogSpy.getHome.and.returnValue(
      of({ featuredProducts: [], categories: [], brands: [], currency: { code: 'HNL', symbol: 'L' } })
    );
    catalogSpy.getProducts.and.returnValue(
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
    catalogSpy.getCategories.and.returnValue(of([]));
    catalogSpy.getBrands.and.returnValue(of([]));
    catalogSpy.getProductBySlug.and.returnValue(
      of({
        id: 'p-1',
        sku: 'SKU-1',
        name: 'Producto Demo',
        slug: 'producto-demo',
        shortDescription: null,
        description: null,
        price: 1000,
        isFeatured: false,
        metaTitle: null,
        metaDescription: null,
        categoryId: 'c-1',
        categoryName: 'Smartphones',
        categorySlug: 'smartphones',
        brandId: 'b-1',
        brandName: 'Apple',
        brandSlug: 'apple',
        brandLogoUrl: null,
        stockAvailable: 2,
        availabilityStatus: 'in_stock',
        images: [],
        attributes: [],
        relatedProducts: [],
        currency: { code: 'HNL', symbol: 'L' },
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      })
    );

    const cartSpy = jasmine.createSpyObj<CartService>(
      'CartService',
      ['loadCart', 'getPaymentMethods', 'getOrderByNumber', 'closeDrawer', 'toggleDrawer', 'clearError'],
      {
        cart: signal(null).asReadonly(),
        items: signal([]).asReadonly(),
        itemCount: signal(0).asReadonly(),
        subtotal: signal(0).asReadonly(),
        hasStockIssues: signal(false).asReadonly(),
        loading: signal(false).asReadonly(),
        updatingProductId: signal(null).asReadonly(),
        drawerOpen: signal(false).asReadonly(),
        error: signal(null).asReadonly(),
        currency: signal({ code: 'HNL', symbol: 'L' }).asReadonly(),
      }
    );
    cartSpy.loadCart.and.returnValue(of(null));
    cartSpy.getPaymentMethods.and.returnValue(of([]));
    cartSpy.getOrderByNumber.and.returnValue(of({} as any));

    const configSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configSpy.getPublicBranding.and.returnValue(of({} as never));

    const seoSpy = jasmine.createSpyObj('SeoService', ['updateTags', 'setProductJsonLd', 'clearJsonLd']);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter(routes),
        BrandingService,
        ThemeService,
        { provide: PublicCatalogService, useValue: catalogSpy },
        { provide: CartService, useValue: cartSpy },
        { provide: ConfigService, useValue: configSpy },
        { provide: SeoService, useValue: seoSpy },
        { provide: PLATFORM_ID, useValue: 'browser' },
        TransferState,
      ],
    });

    const router = TestBed.inject(Router);

    expect(await router.navigateByUrl('/')).toBeTrue();
    expect(router.url).toBe('/');

    expect(await router.navigateByUrl('/catalogo?q=iphone')).toBeTrue();
    expect(router.url).toBe('/catalogo?q=iphone');

    expect(await router.navigateByUrl('/productos/producto-demo')).toBeTrue();
    expect(router.url).toBe('/productos/producto-demo');

    expect(await router.navigateByUrl('/carrito')).toBeTrue();
    expect(router.url).toBe('/carrito');

    expect(await router.navigateByUrl('/checkout')).toBeTrue();
    expect(router.url).toBe('/checkout');

    expect(await router.navigateByUrl('/pedido-confirmado/JD-2026-0001')).toBeTrue();
    expect(router.url).toBe('/pedido-confirmado/JD-2026-0001');

    expect(await router.navigateByUrl('/contacto')).toBeTrue();
    expect(router.url).toBe('/contacto');

    expect(await router.navigateByUrl('/ruta-inexistente-xyz')).toBeTrue();
    expect(router.url).toBe('/');
  });
});
