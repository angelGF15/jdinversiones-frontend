import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID, TransferState, provideZonelessChangeDetection } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { OrderConfirmationComponent } from './order-confirmation.component';
import { CartService } from '../../../core/services/cart/cart.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { ConfigService } from '../../../core/services/config/config.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import { PublicOrderSummary } from '../../../core/models/public-checkout.models';
import { PublicBranding } from '../../../core/models/config.models';

describe('OrderConfirmationComponent', () => {
  let fixture: ComponentFixture<OrderConfirmationComponent>;
  let cartServiceStub: jasmine.SpyObj<CartService>;
  let seoSpy: jasmine.SpyObj<SeoService>;
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const mockOrder: PublicOrderSummary = {
    orderId: 'ord-100',
    orderNumber: 'JD-2026-0042',
    savedCustomer: true,
    statusCode: 'PENDING',
    statusName: 'Pendiente',
    paymentMethodId: 'pm-1',
    paymentMethodName: 'Transferencia Bancaria',
    paymentMethodInstructions: 'Depositar en cuenta BAC #987654321.',
    currency: 'HNL',
    subtotal: 24500,
    shippingCost: 0,
    discount: 0,
    total: 24500,
    notes: 'Llamar antes de entregar',
    items: [
      {
        productId: 'prod-1',
        sku: 'IPH-15',
        name: 'iPhone 15 128GB',
        slug: 'iphone-15-128gb',
        brandName: 'Apple',
        primaryImageUrl: null,
        quantity: 1,
        unitPrice: 24500,
        subtotal: 24500,
      },
    ],
    shippingAddress: {
      firstName: 'Carlos',
      lastName: 'Mendoza',
      email: 'carlos@ejemplo.com',
      phone: '9988-7766',
      addressLine: 'Colonia Kennedy, bloque 4',
      city: 'Tegucigalpa',
      department: 'Francisco Morazán',
      country: 'Honduras',
      postalCode: '11101',
    },
    billingAddress: {
      firstName: 'Carlos',
      lastName: 'Mendoza',
      email: 'carlos@ejemplo.com',
      phone: '9988-7766',
      addressLine: 'Colonia Kennedy, bloque 4',
      city: 'Tegucigalpa',
      department: 'Francisco Morazán',
      country: 'Honduras',
      postalCode: '11101',
    },
    createdAt: '2026-11-22T15:00:00Z',
  };

  const mockBranding: PublicBranding = {
    brand: {
      name: 'JDinversiones',
      tagline: 'Tienda',
      logoUrl: null,
      primaryColor: '#032EDD',
    },
    contact: { email: 'ventas@jd.hn', phone: '2200-1100', whatsapp: '9988-7766' },
    social: { facebookUrl: null, instagramUrl: null },
  };

  function setup(orderNumber: string, historyState: unknown = {}): void {
    window.history.replaceState(historyState, '', `/pedido-confirmado/${orderNumber}`);
    paramMap$ = new BehaviorSubject(convertToParamMap({ orderNumber }));

    cartServiceStub = jasmine.createSpyObj<CartService>('CartService', ['getOrderByNumber']);
    cartServiceStub.getOrderByNumber.and.returnValue(of(mockOrder));

    seoSpy = jasmine.createSpyObj<SeoService>('SeoService', ['updateTags']);
    const configSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configSpy.getPublicBranding.and.returnValue(of(mockBranding));

    TestBed.configureTestingModule({
      imports: [OrderConfirmationComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BrandingService,
        { provide: CartService, useValue: cartServiceStub },
        { provide: ConfigService, useValue: configSpy },
        { provide: SeoService, useValue: seoSpy },
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
        { provide: PLATFORM_ID, useValue: 'browser' },
        TransferState,
      ],
    });

    TestBed.inject(BrandingService).load().subscribe();
    fixture = TestBed.createComponent(OrderConfirmationComponent);
    fixture.detectChanges();
  }

  afterEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it('debe mostrar la orden desde history.state inmediatamente sin llamada HTTP extra', () => {
    setup('JD-2026-0042', { order: mockOrder });

    expect(cartServiceStub.getOrderByNumber).not.toHaveBeenCalled();
    expect(seoSpy.updateTags).toHaveBeenCalledWith(
      jasmine.objectContaining({ noIndex: true })
    );

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="order-folio"]')?.textContent).toContain('JD-2026-0042');
    expect(el.querySelector('[data-testid="order-status-badge"]')?.textContent).toContain(
      'Pendiente de validación'
    );
    expect(el.querySelector('[data-testid="saved-customer-notice"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="order-payment-instructions"]')?.textContent).toContain(
      'BAC #987654321'
    );
    expect(el.querySelector('[data-testid="order-total-amount"]')?.textContent).toContain(
      'L 24,500.00'
    );

    const waLink = el.querySelector('[data-testid="order-whatsapp-cta"]') as HTMLAnchorElement;
    expect(waLink?.href).toContain('https://wa.me/50499887766');
    expect(decodeURIComponent(waLink.href)).toContain('JD-2026-0042');
    expect(decodeURIComponent(waLink.href)).toContain('Carlos Mendoza');
    expect(decodeURIComponent(waLink.href)).toContain('Transferencia Bancaria');
  });

  it('debe consultar getOrderByNumber cuando no existe history.state (ej. recarga F5)', () => {
    setup('JD-2026-0042', {});

    expect(cartServiceStub.getOrderByNumber).toHaveBeenCalledWith('JD-2026-0042');
    expect(fixture.nativeElement.querySelector('[data-testid="order-folio"]')?.textContent).toContain(
      'JD-2026-0042'
    );
  });

  it('debe mostrar vista limpia explicativa cuando la API responde 404 (otra sesión)', () => {
    window.history.replaceState({}, '', '/pedido-confirmado/JD-2026-9999');
    paramMap$ = new BehaviorSubject(convertToParamMap({ orderNumber: 'JD-2026-9999' }));

    cartServiceStub = jasmine.createSpyObj<CartService>('CartService', ['getOrderByNumber']);
    cartServiceStub.getOrderByNumber.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 404 }))
    );

    seoSpy = jasmine.createSpyObj<SeoService>('SeoService', ['updateTags']);
    const configSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configSpy.getPublicBranding.and.returnValue(of(mockBranding));

    TestBed.configureTestingModule({
      imports: [OrderConfirmationComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BrandingService,
        { provide: CartService, useValue: cartServiceStub },
        { provide: ConfigService, useValue: configSpy },
        { provide: SeoService, useValue: seoSpy },
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
        { provide: PLATFORM_ID, useValue: 'browser' },
        TransferState,
      ],
    });

    TestBed.inject(BrandingService).load().subscribe();
    fixture = TestBed.createComponent(OrderConfirmationComponent);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="order-not-found-state"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="order-not-found-whatsapp-cta"]')).toBeTruthy();
    expect(el.textContent).toContain('misma sesión');
  });
});
