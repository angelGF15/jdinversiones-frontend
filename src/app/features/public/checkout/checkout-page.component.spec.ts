import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID, TransferState, provideZonelessChangeDetection, signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { CheckoutPageComponent } from './checkout-page.component';
import { CartService } from '../../../core/services/cart/cart.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { ConfigService } from '../../../core/services/config/config.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import {
  PublicCartItem,
  PublicOrderSummary,
  PublicPaymentMethod,
} from '../../../core/models/public-checkout.models';
import { PublicBranding } from '../../../core/models/config.models';

describe('CheckoutPageComponent', () => {
  let fixture: ComponentFixture<CheckoutPageComponent>;
  let component: CheckoutPageComponent;
  let cartServiceStub: jasmine.SpyObj<CartService>;
  let seoSpy: jasmine.SpyObj<SeoService>;
  let router: Router;

  const cartSig = signal<any>(null);
  const itemsSig = signal<PublicCartItem[]>([]);
  const itemCountSig = signal(0);
  const subtotalSig = signal(0);
  const hasStockIssuesSig = signal(false);
  const loadingSig = signal(false);
  const currencySig = signal({ code: 'HNL', symbol: 'L' });

  const mockItem: PublicCartItem = {
    itemId: 'item-1',
    productId: 'prod-1',
    sku: 'S24-ULTRA',
    name: 'Samsung Galaxy S24 Ultra',
    slug: 'samsung-galaxy-s24-ultra',
    brandName: 'Samsung',
    primaryImageUrl: null,
    quantity: 1,
    unitPrice: 31000,
    currentPrice: 31000,
    lineSubtotal: 31000,
    stockAvailable: 4,
    availabilityStatus: 'in_stock',
    isProductActive: true,
    hasStockIssue: false,
  };

  const mockPaymentMethods: PublicPaymentMethod[] = [
    {
      id: 'pm-1',
      name: 'Transferencia Bancaria',
      instructions: 'BAC Credomatic Cuenta #123456789 a nombre de JDinversiones.',
    },
    {
      id: 'pm-2',
      name: 'Pago contra entrega',
      instructions: 'Disponible únicamente en Tegucigalpa y San Pedro Sula.',
    },
  ];

  const mockOrderSummary: PublicOrderSummary = {
    orderId: 'ord-1',
    orderNumber: 'JD-2026-0001',
    savedCustomer: true,
    statusCode: 'PENDING',
    statusName: 'Pendiente',
    paymentMethodId: 'pm-1',
    paymentMethodName: 'Transferencia Bancaria',
    paymentMethodInstructions: mockPaymentMethods[0].instructions,
    currency: 'HNL',
    subtotal: 31000,
    shippingCost: 0,
    discount: 0,
    total: 31000,
    notes: 'Entregar por la tarde',
    items: [
      {
        productId: 'prod-1',
        sku: 'S24-ULTRA',
        name: 'Samsung Galaxy S24 Ultra',
        slug: 'samsung-galaxy-s24-ultra',
        brandName: 'Samsung',
        primaryImageUrl: null,
        quantity: 1,
        unitPrice: 31000,
        subtotal: 31000,
      },
    ],
    shippingAddress: {
      firstName: 'Ana',
      lastName: 'López',
      email: 'ana@ejemplo.com',
      phone: null,
      addressLine: 'Colonia Palmira, bloque B',
      city: 'Tegucigalpa',
      department: 'Francisco Morazán',
      country: 'Honduras',
      postalCode: null,
    },
    billingAddress: {
      firstName: 'Ana',
      lastName: 'López',
      email: 'ana@ejemplo.com',
      phone: null,
      addressLine: 'Colonia Palmira, bloque B',
      city: 'Tegucigalpa',
      department: 'Francisco Morazán',
      country: 'Honduras',
      postalCode: null,
    },
    createdAt: '2026-11-22T12:00:00Z',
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

  beforeEach(() => {
    cartSig.set({ items: [mockItem] });
    itemsSig.set([mockItem]);
    itemCountSig.set(1);
    subtotalSig.set(31000);
    hasStockIssuesSig.set(false);
    loadingSig.set(false);

    cartServiceStub = jasmine.createSpyObj<CartService>(
      'CartService',
      ['loadCart', 'getPaymentMethods', 'submitCheckout'],
      {
        cart: cartSig.asReadonly(),
        items: itemsSig.asReadonly(),
        itemCount: itemCountSig.asReadonly(),
        subtotal: subtotalSig.asReadonly(),
        hasStockIssues: hasStockIssuesSig.asReadonly(),
        loading: loadingSig.asReadonly(),
        currency: currencySig.asReadonly(),
      }
    );
    cartServiceStub.loadCart.and.returnValue(of(null));
    cartServiceStub.getPaymentMethods.and.returnValue(of(mockPaymentMethods));
    cartServiceStub.submitCheckout.and.returnValue(of(mockOrderSummary));

    seoSpy = jasmine.createSpyObj<SeoService>('SeoService', ['updateTags']);
    const configSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configSpy.getPublicBranding.and.returnValue(of(mockBranding));

    TestBed.configureTestingModule({
      imports: [CheckoutPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BrandingService,
        { provide: CartService, useValue: cartServiceStub },
        { provide: ConfigService, useValue: configSpy },
        { provide: SeoService, useValue: seoSpy },
        { provide: PLATFORM_ID, useValue: 'browser' },
        TransferState,
      ],
    });

    TestBed.inject(BrandingService).load().subscribe();
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(CheckoutPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe mostrar estado vacío si el carrito no tiene ítems y no renderizar formulario roto', () => {
    itemsSig.set([]);
    itemCountSig.set(0);
    subtotalSig.set(0);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="checkout-empty-state"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="checkout-step-1"]')).toBeNull();
  });

  it('debe exigir al menos email o teléfono en Paso 1 y poblar ciudades en cascada por departamento', () => {
    expect(seoSpy.updateTags).toHaveBeenCalledWith(
      jasmine.objectContaining({ title: 'Finalizar pedido', noIndex: true })
    );

    component.contactGroup.patchValue({ firstName: 'Ana', lastName: 'López', email: '', phone: '' });
    component.shippingAddressGroup.patchValue({
      department: 'Francisco Morazán',
      city: 'Tegucigalpa',
      addressLine: 'Colonia Palmira, bloque B',
    });

    expect(component.shippingCities()).toContain('Tegucigalpa');

    component.goToStep2();
    fixture.detectChanges();

    expect(component.currentStep()).toBe(1);
    expect(component.contactGroup.hasError('atLeastOneContact')).toBeTrue();
    expect(fixture.nativeElement.querySelector('[data-testid="at-least-one-contact-error"]')).toBeTruthy();

    // Ahora agregamos email válido y avanzamos a Paso 2
    component.contactGroup.controls.email.setValue('ana@ejemplo.com');
    component.goToStep2();
    fixture.detectChanges();

    expect(component.currentStep()).toBe(2);
    expect(fixture.nativeElement.querySelector('[data-testid="assisted-payment-banner"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="checkout-whatsapp-cta"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="payment-method-instructions"]')?.textContent).toContain(
      'BAC Credomatic'
    );
  });

  it('debe mostrar campos de facturación si se desmarca billingSameAsShipping y enviar checkout navegando a confirmación', () => {
    const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);

    component.contactGroup.patchValue({
      firstName: 'Ana',
      lastName: 'López',
      email: 'ana@ejemplo.com',
      phone: '',
    });
    component.shippingAddressGroup.patchValue({
      department: 'Francisco Morazán',
      city: 'Tegucigalpa',
      addressLine: 'Colonia Palmira, bloque B',
    });
    component.checkoutForm.controls.saveCustomer.setValue(true);
    component.goToStep2();
    fixture.detectChanges();

    // Desmarcar misma dirección de facturación
    component.checkoutForm.controls.billingSameAsShipping.setValue(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="billing-separate-section"]')).toBeTruthy();

    // Volver a marcar misma dirección y confirmar pedido
    component.checkoutForm.controls.billingSameAsShipping.setValue(true);
    component.checkoutForm.controls.notes.setValue('Entregar por la tarde');
    fixture.detectChanges();

    component.submitOrder();

    expect(cartServiceStub.submitCheckout).toHaveBeenCalledWith(
      jasmine.objectContaining({
        paymentMethodId: 'pm-1',
        firstName: 'Ana',
        lastName: 'López',
        email: 'ana@ejemplo.com',
        billingSameAsShipping: true,
        saveCustomer: true,
        notes: 'Entregar por la tarde',
      })
    );
    expect(navigateSpy).toHaveBeenCalledWith(['/pedido-confirmado', 'JD-2026-0001'], {
      state: { order: mockOrderSummary },
    });
  });

  it('debe mostrar alerta clara con enlace a /carrito ante error 409 de stock insuficiente', () => {
    cartServiceStub.submitCheckout.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'Stock insuficiente para Samsung Galaxy S24 Ultra' },
          })
      )
    );

    component.contactGroup.patchValue({
      firstName: 'Ana',
      lastName: 'López',
      phone: '9988-7766',
    });
    component.shippingAddressGroup.patchValue({
      department: 'Cortés',
      city: 'San Pedro Sula',
      addressLine: 'Barrio Río de Piedras',
    });
    component.goToStep2();
    fixture.detectChanges();

    component.submitOrder();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="checkout-submit-error"]')?.textContent).toContain(
      'Stock insuficiente'
    );
    expect(el.querySelector('[data-testid="checkout-error-cart-link"]')).toBeTruthy();
  });
});
