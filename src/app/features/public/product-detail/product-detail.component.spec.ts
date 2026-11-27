import {
  ComponentFixture,
  DeferBlockBehavior,
  DeferBlockState,
  TestBed,
} from '@angular/core/testing';
import { PLATFORM_ID, TransferState, provideZonelessChangeDetection } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, ParamMap, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { ProductDetailComponent } from './product-detail.component';
import { PublicCatalogService } from '../../../core/services/public-catalog/public-catalog.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { ConfigService } from '../../../core/services/config/config.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import { CartService } from '../../../core/services/cart/cart.service';
import { PublicBranding } from '../../../core/models/config.models';
import { PublicProductDetail } from '../../../core/models/public-catalog.models';
import { PublicCart } from '../../../core/models/public-checkout.models';

describe('ProductDetailComponent', () => {
  let fixture: ComponentFixture<ProductDetailComponent>;
  let component: ProductDetailComponent;
  let catalogSpy: jasmine.SpyObj<PublicCatalogService>;
  let seoSpy: jasmine.SpyObj<SeoService>;
  let cartSpy: jasmine.SpyObj<CartService>;
  let paramMap$: BehaviorSubject<ParamMap>;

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
      facebookUrl: null,
      instagramUrl: null,
    },
    currency: { code: 'HNL', symbol: 'L' },
  };

  const mockProduct: PublicProductDetail = {
    id: 'prod-1',
    sku: 'IPH-15-PRO-256',
    name: 'iPhone 15 Pro 256GB',
    slug: 'iphone-15-pro-256gb',
    shortDescription: 'Chasis de titanio y chip A17 Pro.',
    description: 'Incluye garantía de 12 meses y soporte técnico local.',
    price: 28990,
    isFeatured: true,
    metaTitle: 'iPhone 15 Pro 256GB Honduras',
    metaDescription: 'Compra iPhone 15 Pro con stock real.',
    categoryId: 'cat-1',
    categoryName: 'Smartphones',
    categorySlug: 'smartphones',
    brandId: 'brand-1',
    brandName: 'Apple',
    brandSlug: 'apple',
    brandLogoUrl: null,
    stockAvailable: 3,
    availabilityStatus: 'low_stock',
    images: [
      {
        id: 'img-1',
        imageUrl: 'https://cdn.example.com/iphone-front.jpg',
        altText: 'Vista frontal',
        displayOrder: 1,
        isPrimary: true,
      },
      {
        id: 'img-2',
        imageUrl: 'https://cdn.example.com/iphone-back.jpg',
        altText: 'Vista trasera',
        displayOrder: 2,
        isPrimary: false,
      },
    ],
    attributes: [
      { attributeId: 'a-1', name: 'Almacenamiento', value: '256 GB', displayOrder: 1 },
      { attributeId: 'a-2', name: 'Pantalla', value: '6.1" OLED 120Hz', displayOrder: 2 },
    ],
    relatedProducts: [
      {
        id: 'rel-1',
        sku: 'AIR-PRO-2',
        name: 'AirPods Pro 2',
        slug: 'airpods-pro-2',
        shortDescription: 'Cancelación activa de ruido.',
        price: 6500,
        isFeatured: false,
        categoryId: 'cat-2',
        categoryName: 'Accesorios',
        categorySlug: 'accesorios',
        brandId: 'brand-1',
        brandName: 'Apple',
        brandSlug: 'apple',
        primaryImageUrl: null,
        secondaryImageUrl: null,
        stockAvailable: 12,
        availabilityStatus: 'in_stock',
        createdAt: '2026-01-05T00:00:00Z',
      },
    ],
    currency: { code: 'HNL', symbol: 'L' },
    createdAt: '2026-01-10T00:00:00Z',
    updatedAt: '2026-01-11T00:00:00Z',
  };

  async function setup(slug = 'iphone-15-pro-256gb', responseObs = of(mockProduct)) {
    paramMap$ = new BehaviorSubject<ParamMap>(convertToParamMap({ slug }));

    catalogSpy = jasmine.createSpyObj('PublicCatalogService', ['getProductBySlug']);
    catalogSpy.getProductBySlug.and.returnValue(responseObs);

    const configSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configSpy.getPublicBranding.and.returnValue(of(mockBranding));

    seoSpy = jasmine.createSpyObj('SeoService', ['updateTags', 'setProductJsonLd', 'clearJsonLd']);

    cartSpy = jasmine.createSpyObj('CartService', ['addItem', 'openDrawer']);
    cartSpy.addItem.and.returnValue(
      of({
        cartId: 'cart-1',
        sessionId: 'sess-1',
        items: [],
        itemCount: 1,
        subtotal: 28990,
        currency: { code: 'HNL', symbol: 'L' },
        hasStockIssues: false,
      } as PublicCart)
    );

    TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      imports: [ProductDetailComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BrandingService,
        { provide: PublicCatalogService, useValue: catalogSpy },
        { provide: ConfigService, useValue: configSpy },
        { provide: SeoService, useValue: seoSpy },
        { provide: CartService, useValue: cartSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
          },
        },
        { provide: PLATFORM_ID, useValue: 'browser' },
        TransferState,
      ],
    });

    TestBed.inject(BrandingService).load().subscribe();
    fixture = TestBed.createComponent(ProductDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const deferBlocks = await fixture.getDeferBlocks();
    for (const block of deferBlocks) {
      await block.render(DeferBlockState.Complete);
    }
    fixture.detectChanges();
  }

  it('debe renderizar galería, especificaciones, relacionados, SEO y JSON-LD y limpiar JSON-LD al destruir', async () => {
    await setup();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('h1')?.textContent).toContain('iPhone 15 Pro 256GB');
    expect(el.textContent).toContain('SKU: IPH-15-PRO-256');
    expect(el.textContent).toContain('L 28,990.00');
    expect(el.textContent).toContain('Últimas unidades (3)');
    expect(el.textContent).toContain('Almacenamiento');
    expect(el.textContent).toContain('256 GB');
    expect(el.textContent).toContain('También te puede interesar');
    expect(el.textContent).toContain('AirPods Pro 2');

    expect(seoSpy.updateTags).toHaveBeenCalledWith(
      jasmine.objectContaining({
        title: 'iPhone 15 Pro 256GB Honduras',
        type: 'product',
        path: '/productos/iphone-15-pro-256gb',
      })
    );
    expect(seoSpy.setProductJsonLd).toHaveBeenCalledWith(
      jasmine.objectContaining({
        sku: 'IPH-15-PRO-256',
        price: 28990,
        currencyCode: 'HNL',
        availabilityStatus: 'low_stock',
      })
    );

    fixture.destroy();
    expect(seoSpy.clearJsonLd).toHaveBeenCalled();
  });

  it('debe navegar la galería con miniaturas y teclas ArrowRight / ArrowLeft', async () => {
    await setup();

    expect(component.selectedImageIndex()).toBe(0);
    component.onWindowKeydown(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(component.selectedImageIndex()).toBe(1);

    component.onWindowKeydown(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(component.selectedImageIndex()).toBe(0);
  });

  it('debe limitar selector de cantidad a stockAvailable y generar CTA WhatsApp con SKU y cantidad', async () => {
    await setup();

    expect(component.quantity()).toBe(1);
    component.incrementQuantity();
    component.incrementQuantity();
    component.incrementQuantity(); // Tope en stockAvailable = 3
    expect(component.quantity()).toBe(3);

    fixture.detectChanges();
    const waCta = fixture.nativeElement.querySelector(
      '[data-testid="whatsapp-cta"]'
    ) as HTMLAnchorElement;
    expect(waCta).toBeTruthy();
    expect(waCta.textContent).toContain('Pedir por WhatsApp');
    const decodedHref = decodeURIComponent(waCta.href);
    expect(decodedHref).toContain('https://wa.me/50499887766');
    expect(decodedHref).toContain('IPH-15-PRO-256');
    expect(decodedHref).toContain('3 unidades');
    expect(decodedHref).toContain('/productos/iphone-15-pro-256gb');
  });

  it('cuando stockAvailable === 0 debe deshabilitar cantidad y Agregar al carrito, manteniendo Consultar disponibilidad por WhatsApp', async () => {
    await setup(
      'iphone-15-pro-256gb',
      of({
        ...mockProduct,
        stockAvailable: 0,
        availabilityStatus: 'out_of_stock',
      })
    );

    expect(component.hasStock()).toBeFalse();
    expect(component.canIncrement()).toBeFalse();
    expect(component.canDecrement()).toBeFalse();

    const addBtn = fixture.nativeElement.querySelector(
      '[data-testid="add-to-cart-cta"]'
    ) as HTMLButtonElement;
    expect(addBtn).toBeTruthy();
    expect(addBtn.disabled).toBeTrue();

    const waCta = fixture.nativeElement.querySelector(
      '[data-testid="whatsapp-cta"]'
    ) as HTMLAnchorElement;
    expect(waCta).toBeTruthy();
    expect(waCta.textContent).toContain('Consultar disponibilidad por WhatsApp');
    expect(decodeURIComponent(waCta.href)).toContain('consultar disponibilidad');
  });

  it('debe agregar al carrito con la cantidad seleccionada y abrir el drawer', async () => {
    await setup();
    component.incrementQuantity(); // quantity = 2
    fixture.detectChanges();

    const addBtn = fixture.nativeElement.querySelector(
      '[data-testid="add-to-cart-cta"]'
    ) as HTMLButtonElement;
    addBtn.click();
    fixture.detectChanges();

    expect(cartSpy.addItem).toHaveBeenCalledWith('prod-1', 2);
    expect(cartSpy.openDrawer).toHaveBeenCalled();
  });

  it('debe mostrar mensaje de error claro si agregar al carrito falla por stock', async () => {
    await setup();
    cartSpy.addItem.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { message: 'Stock insuficiente para la cantidad solicitada.' },
          })
      )
    );

    component.addToCart();
    fixture.detectChanges();

    const errEl = fixture.nativeElement.querySelector('[data-testid="add-to-cart-error"]');
    expect(errEl?.textContent).toContain('Stock insuficiente para la cantidad solicitada.');
    expect(cartSpy.openDrawer).not.toHaveBeenCalled();
  });

  it('debe recargar el producto reactivamente al cambiar :slug en paramMap', async () => {
    await setup();
    const secondProduct: PublicProductDetail = {
      ...mockProduct,
      id: 'prod-2',
      slug: 'airpods-pro-2',
      name: 'AirPods Pro 2',
      sku: 'AIR-PRO-2',
    };
    catalogSpy.getProductBySlug.and.returnValue(of(secondProduct));

    component.selectImage(1);
    component.incrementQuantity();

    paramMap$.next(convertToParamMap({ slug: 'airpods-pro-2' }));
    fixture.detectChanges();

    expect(catalogSpy.getProductBySlug).toHaveBeenCalledWith('airpods-pro-2');
    expect(component.product()?.name).toBe('AirPods Pro 2');
    expect(component.selectedImageIndex()).toBe(0);
    expect(component.quantity()).toBe(1);
  });

  it('debe mostrar vista 404 elegante con CTA al catálogo y noIndex si el backend responde 404', async () => {
    await setup(
      'no-existe',
      throwError(() => new HttpErrorResponse({ status: 404, statusText: 'Not Found' }))
    );

    expect(component.notFound()).toBeTrue();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Producto no disponible');
    expect(el.textContent).toContain('Volver al catálogo');
    expect(seoSpy.updateTags).toHaveBeenCalledWith(
      jasmine.objectContaining({ noIndex: true })
    );
  });
});
