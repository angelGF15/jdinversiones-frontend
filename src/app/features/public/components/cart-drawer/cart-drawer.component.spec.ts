import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID, TransferState, provideZonelessChangeDetection, signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CartDrawerComponent } from './cart-drawer.component';
import { CartService } from '../../../../core/services/cart/cart.service';
import { BrandingService } from '../../../../core/services/branding/branding.service';
import { ConfigService } from '../../../../core/services/config/config.service';
import { PublicCartItem } from '../../../../core/models/public-checkout.models';
import { PublicBranding } from '../../../../core/models/config.models';

describe('CartDrawerComponent', () => {
  let fixture: ComponentFixture<CartDrawerComponent>;
  let component: CartDrawerComponent;
  let cartServiceStub: jasmine.SpyObj<CartService>;

  const drawerOpenSig = signal(false);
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
    sku: 'IPH-15',
    name: 'iPhone 15 128GB',
    slug: 'iphone-15-128gb',
    brandName: 'Apple',
    primaryImageUrl: null,
    quantity: 1,
    unitPrice: 24000,
    currentPrice: 24000,
    lineSubtotal: 24000,
    stockAvailable: 3,
    availabilityStatus: 'low_stock',
    isProductActive: true,
    hasStockIssue: false,
  };

  const mockBranding: PublicBranding = {
    brand: {
      name: 'JDinversiones',
      tagline: 'Tienda',
      logoUrl: null,
      primaryColor: '#032EDD',
    },
    contact: { email: null, phone: null, whatsapp: '9988-7766' },
    social: { facebookUrl: null, instagramUrl: null },
  };

  beforeEach(() => {
    drawerOpenSig.set(false);
    itemsSig.set([]);
    itemCountSig.set(0);
    subtotalSig.set(0);
    hasStockIssuesSig.set(false);
    loadingSig.set(false);
    updatingProductIdSig.set(null);
    errorSig.set(null);

    cartServiceStub = jasmine.createSpyObj<CartService>(
      'CartService',
      ['closeDrawer', 'updateQuantity', 'removeItem', 'clearError'],
      {
        drawerOpen: drawerOpenSig.asReadonly(),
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
    cartServiceStub.updateQuantity.and.returnValue(of({} as any));
    cartServiceStub.removeItem.and.returnValue(of({} as any));

    const configSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configSpy.getPublicBranding.and.returnValue(of(mockBranding));

    TestBed.configureTestingModule({
      imports: [CartDrawerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BrandingService,
        { provide: CartService, useValue: cartServiceStub },
        { provide: ConfigService, useValue: configSpy },
        { provide: PLATFORM_ID, useValue: 'browser' },
        TransferState,
      ],
    });

    TestBed.inject(BrandingService).load().subscribe();
    fixture = TestBed.createComponent(CartDrawerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('no debe renderizar el diálogo cuando drawerOpen es false', () => {
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });

  it('debe renderizar diálogo accesible y cerrarse con Escape o backdrop', () => {
    drawerOpenSig.set(true);
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog.getAttribute('aria-modal')).toBe('true');

    const backdrop = fixture.nativeElement.querySelector('[data-testid="cart-drawer-backdrop"]');
    backdrop.click();
    expect(cartServiceStub.closeDrawer).toHaveBeenCalledTimes(1);

    component.onEscapeKey();
    expect(cartServiceStub.closeDrawer).toHaveBeenCalledTimes(2);
  });

  it('debe listar ítems, actualizar cantidad, eliminar y deshabilitar checkout si hay problemas de stock', () => {
    drawerOpenSig.set(true);
    itemsSig.set([mockItem]);
    itemCountSig.set(1);
    subtotalSig.set(24000);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('iPhone 15 128GB');
    expect(el.textContent).toContain('L 24,000.00');
    expect(el.textContent).toContain('Ver carrito');

    component.incrementItem(mockItem);
    expect(cartServiceStub.updateQuantity).toHaveBeenCalledWith('prod-1', 2);

    component.removeItem(mockItem);
    expect(cartServiceStub.removeItem).toHaveBeenCalledWith('prod-1');

    // Con problema de stock, el botón Finalizar pedido debe estar deshabilitado
    itemsSig.set([{ ...mockItem, hasStockIssue: true, stockAvailable: 0 }]);
    hasStockIssuesSig.set(true);
    fixture.detectChanges();

    const checkoutBtn = el.querySelector('[data-testid="drawer-checkout-cta"]') as HTMLButtonElement;
    expect(checkoutBtn.tagName.toLowerCase()).toBe('button');
    expect(checkoutBtn.disabled).toBeTrue();
  });
});
