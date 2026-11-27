import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID, TransferState, provideZonelessChangeDetection, signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CartPageComponent } from './cart-page.component';
import { CartService } from '../../../core/services/cart/cart.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { ConfigService } from '../../../core/services/config/config.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import { PublicCartItem } from '../../../core/models/public-checkout.models';
import { PublicBranding } from '../../../core/models/config.models';

describe('CartPageComponent', () => {
  let fixture: ComponentFixture<CartPageComponent>;
  let component: CartPageComponent;
  let cartServiceStub: jasmine.SpyObj<CartService>;
  let seoSpy: jasmine.SpyObj<SeoService>;

  const itemsSig = signal<PublicCartItem[]>([]);
  const itemCountSig = signal(0);
  const subtotalSig = signal(0);
  const hasStockIssuesSig = signal(false);
  const loadingSig = signal(false);
  const updatingProductIdSig = signal<string | null>(null);
  const errorSig = signal<string | null>(null);
  const currencySig = signal({ code: 'HNL', symbol: 'L' });

  const mockItem: PublicCartItem = {
    itemId: 'item-1',
    productId: 'prod-1',
    sku: 'IPH-15-PRO',
    name: 'iPhone 15 Pro 256GB',
    slug: 'iphone-15-pro-256gb',
    brandName: 'Apple',
    primaryImageUrl: null,
    quantity: 2,
    unitPrice: 28000,
    currentPrice: 28500,
    lineSubtotal: 57000,
    stockAvailable: 5,
    availabilityStatus: 'in_stock',
    isProductActive: true,
    hasStockIssue: false,
  };

  const mockBranding: PublicBranding = {
    brand: {
      name: 'JDinversiones',
      tagline: 'Tienda y Centro Técnico',
      logoUrl: null,
      primaryColor: '#032EDD',
    },
    contact: { email: 'ventas@jd.hn', phone: '2200-1100', whatsapp: '9988-7766' },
    social: { facebookUrl: null, instagramUrl: null },
  };

  beforeEach(() => {
    itemsSig.set([]);
    itemCountSig.set(0);
    subtotalSig.set(0);
    hasStockIssuesSig.set(false);
    loadingSig.set(false);
    updatingProductIdSig.set(null);
    errorSig.set(null);

    cartServiceStub = jasmine.createSpyObj<CartService>(
      'CartService',
      ['loadCart', 'updateQuantity', 'removeItem', 'clearCart', 'clearError'],
      {
        items: itemsSig.asReadonly(),
        itemCount: itemCountSig.asReadonly(),
        subtotal: subtotalSig.asReadonly(),
        hasStockIssues: hasStockIssuesSig.asReadonly(),
        loading: loadingSig.asReadonly(),
        updatingProductId: updatingProductIdSig.asReadonly(),
        error: errorSig.asReadonly(),
        currency: currencySig.asReadonly(),
      }
    );
    cartServiceStub.loadCart.and.returnValue(of(null));
    cartServiceStub.updateQuantity.and.returnValue(of({} as any));
    cartServiceStub.removeItem.and.returnValue(of({} as any));
    cartServiceStub.clearCart.and.returnValue(of({} as any));

    seoSpy = jasmine.createSpyObj<SeoService>('SeoService', ['updateTags']);
    const configSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configSpy.getPublicBranding.and.returnValue(of(mockBranding));

    TestBed.configureTestingModule({
      imports: [CartPageComponent],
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
    fixture = TestBed.createComponent(CartPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe configurar SEO con noIndex: true y mostrar estado vacío cuando no hay ítems', () => {
    expect(seoSpy.updateTags).toHaveBeenCalledWith(
      jasmine.objectContaining({
        title: 'Carrito de compras',
        noIndex: true,
      })
    );
    expect(cartServiceStub.loadCart).toHaveBeenCalledTimes(1);

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="cart-empty-state"]')).toBeTruthy();
    expect(el.textContent).toContain('Explorar catálogo');
  });

  it('debe renderizar ítems, aviso de precio actualizado, totales, WhatsApp y permitir stepper/eliminar/vaciar', () => {
    itemsSig.set([mockItem]);
    itemCountSig.set(2);
    subtotalSig.set(57000);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('iPhone 15 Pro 256GB');
    expect(el.textContent).toContain('SKU: IPH-15-PRO');
    expect(el.textContent).toContain('Envío a coordinar');
    expect(el.querySelector('[data-testid="cart-total-amount"]')?.textContent).toContain('L 57,000.00');
    expect(el.querySelector('[data-testid="price-changed-notice"]')).toBeTruthy();

    const waLink = el.querySelector('[data-testid="cart-whatsapp-cta"]') as HTMLAnchorElement;
    expect(waLink?.href).toContain('https://wa.me/50499887766');

    component.incrementItem(mockItem);
    expect(cartServiceStub.updateQuantity).toHaveBeenCalledWith('prod-1', 3);

    component.decrementItem(mockItem);
    expect(cartServiceStub.updateQuantity).toHaveBeenCalledWith('prod-1', 1);

    component.removeItem(mockItem);
    expect(cartServiceStub.removeItem).toHaveBeenCalledWith('prod-1');

    component.requestClearCart();
    fixture.detectChanges();
    const confirmBtn = el.querySelector('[data-testid="confirm-clear-cart-btn"]') as HTMLButtonElement;
    expect(confirmBtn).toBeTruthy();
    confirmBtn.click();
    expect(cartServiceStub.clearCart).toHaveBeenCalledTimes(1);
  });

  it('debe mostrar banner bloqueante y deshabilitar checkout cuando existen problemas de stock', () => {
    const issueItem: PublicCartItem = {
      ...mockItem,
      quantity: 4,
      stockAvailable: 2,
      hasStockIssue: true,
    };
    itemsSig.set([issueItem]);
    itemCountSig.set(4);
    subtotalSig.set(114000);
    hasStockIssuesSig.set(true);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="cart-stock-issues-banner"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="item-stock-issue-notice"]')).toBeTruthy();

    const checkoutBtn = el.querySelector('[data-testid="cart-checkout-cta"]') as HTMLButtonElement;
    expect(checkoutBtn.tagName.toLowerCase()).toBe('button');
    expect(checkoutBtn.disabled).toBeTrue();

    component.adjustItemToMaxStock(issueItem);
    expect(cartServiceStub.updateQuantity).toHaveBeenCalledWith('prod-1', 2);
  });
});
