import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import {
  PublicCatalogService,
  buildWhatsAppUrl,
  formatPublicPrice,
} from './public-catalog.service';
import { environment } from '../../../../environments/environment';
import {
  PublicBrand,
  PublicCategory,
  PublicHomeResponse,
  PublicProductDetail,
  PublicProductsListResponse,
} from '../../models/public-catalog.models';

describe('PublicCatalogService & helpers', () => {
  let service: PublicCatalogService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/public`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        PublicCatalogService,
      ],
    });

    service = TestBed.inject(PublicCatalogService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('buildWhatsAppUrl()', () => {
    it('debe anteponer 504 a números locales de 8 dígitos y codificar el mensaje', () => {
      const url = buildWhatsAppUrl('9988-7766', 'Hola, me interesa el iPhone 15');
      expect(url).toBe('https://wa.me/50499887766?text=Hola%2C%20me%20interesa%20el%20iPhone%2015');
    });

    it('debe conservar el código de país cuando ya viene incluido', () => {
      const url = buildWhatsAppUrl('+504 9988-7766', 'Consulta');
      expect(url).toBe('https://wa.me/50499887766?text=Consulta');
    });

    it('debe retornar null cuando el teléfono es nulo, vacío o sin dígitos', () => {
      expect(buildWhatsAppUrl(null, 'Hola')).toBeNull();
      expect(buildWhatsAppUrl('   ', 'Hola')).toBeNull();
      expect(buildWhatsAppUrl('---', 'Hola')).toBeNull();
    });
  });

  describe('formatPublicPrice()', () => {
    it('debe formatear montos con símbolo, comas y dos decimales de forma determinística', () => {
      expect(formatPublicPrice(28990)).toBe('L 28,990.00');
      expect(formatPublicPrice(1250.5, '$')).toBe('$ 1,250.50');
      expect(formatPublicPrice(0)).toBe('L 0.00');
    });
  });

  it('debe consultar GET /public/home', () => {
    const mockHome: PublicHomeResponse = {
      featuredProducts: [],
      categories: [],
      brands: [],
      currency: { code: 'HNL', symbol: 'L' },
    };

    service.getHome().subscribe((res) => {
      expect(res).toEqual(mockHome);
    });

    const req = httpMock.expectOne(`${baseUrl}/home`);
    expect(req.request.method).toBe('GET');
    req.flush(mockHome);
  });

  it('debe consultar GET /public/products serializando todos los filtros activos', () => {
    const mockList: PublicProductsListResponse = {
      items: [],
      meta: {
        page: 2,
        limit: 12,
        total: 0,
        totalPages: 0,
        minCatalogPrice: 500,
        maxCatalogPrice: 35000,
      },
      currency: { code: 'HNL', symbol: 'L' },
    };

    service
      .getProducts({
        search: 'iphone',
        category: 'smartphones',
        brands: ['apple', 'samsung'],
        minPrice: 1000,
        maxPrice: 30000,
        inStockOnly: true,
        featuredOnly: false,
        sort: 'price_asc',
        page: 2,
        limit: 12,
      })
      .subscribe((res) => {
        expect(res).toEqual(mockList);
      });

    const req = httpMock.expectOne((r) => r.url === `${baseUrl}/products`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('search')).toBe('iphone');
    expect(req.request.params.get('category')).toBe('smartphones');
    expect(req.request.params.get('brands')).toBe('apple,samsung');
    expect(req.request.params.get('minPrice')).toBe('1000');
    expect(req.request.params.get('maxPrice')).toBe('30000');
    expect(req.request.params.get('inStockOnly')).toBe('true');
    expect(req.request.params.get('featuredOnly')).toBe('false');
    expect(req.request.params.get('sort')).toBe('price_asc');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('12');
    req.flush(mockList);
  });

  it('debe consultar GET /public/products/:slug codificando el slug', () => {
    const mockDetail = {
      id: 'prod-1',
      slug: 'iphone-15-pro',
      name: 'iPhone 15 Pro',
    } as PublicProductDetail;

    service.getProductBySlug('iphone-15-pro').subscribe((res) => {
      expect(res.slug).toBe('iphone-15-pro');
    });

    const req = httpMock.expectOne(`${baseUrl}/products/iphone-15-pro`);
    expect(req.request.method).toBe('GET');
    req.flush(mockDetail);
  });

  it('debe consultar GET /public/categories y GET /public/brands', () => {
    const mockCategories: PublicCategory[] = [
      {
        id: 'cat-1',
        name: 'Smartphones',
        slug: 'smartphones',
        description: null,
        parentId: null,
        parentName: null,
        parentSlug: null,
        imageUrl: null,
        displayOrder: 1,
        activeProductsCount: 8,
      },
    ];
    const mockBrands: PublicBrand[] = [
      {
        id: 'brand-1',
        name: 'Apple',
        slug: 'apple',
        logoUrl: null,
        activeProductsCount: 4,
      },
    ];

    service.getCategories().subscribe((res) => expect(res).toEqual(mockCategories));
    service.getBrands().subscribe((res) => expect(res).toEqual(mockBrands));

    const catReq = httpMock.expectOne(`${baseUrl}/categories`);
    expect(catReq.request.method).toBe('GET');
    catReq.flush(mockCategories);

    const brandReq = httpMock.expectOne(`${baseUrl}/brands`);
    expect(brandReq.request.method).toBe('GET');
    brandReq.flush(mockBrands);
  });
});
