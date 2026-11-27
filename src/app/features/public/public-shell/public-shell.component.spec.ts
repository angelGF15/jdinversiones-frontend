import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID, TransferState, provideZonelessChangeDetection, signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PublicShellComponent } from './public-shell.component';
import { ConfigService } from '../../../core/services/config/config.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { ThemeService } from '../../../core/services/theme/theme.service';
import { CartService } from '../../../core/services/cart/cart.service';
import { PublicBranding } from '../../../core/models/config.models';
import { PublicCartItem } from '../../../core/models/public-checkout.models';

describe('PublicShellComponent', () => {
  let fixture: ComponentFixture<PublicShellComponent>;
  let component: PublicShellComponent;
  let router: Router;
  let configSpy: jasmine.SpyObj<ConfigService>;
  let cartServiceSpy: jasmine.SpyObj<CartService>;

  const itemCountSig = signal(0);
  const drawerOpenSig = signal(false);
  const itemsSig = signal<PublicCartItem[]>([]);
  const subtotalSig = signal(0);
  const hasStockIssuesSig = signal(false);
  const loadingSig = signal(false);
  const updatingProductIdSig = signal<string | null>(null);
  const errorSig = signal<string | null>(null);
  const currencySig = signal({ code: 'HNL', symbol: 'L' });

  const mockBranding: PublicBranding = {
    brand: {
      name: 'JD Inversiones',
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
      heroTitle: 'Hero',
      heroSubtitle: 'Sub',
      heroCtaLabel: 'Explorar',
      about: 'Especialistas en tecnología móvil.',
      address: 'Tegucigalpa, Honduras',
    },
  };

  beforeEach(() => {
    itemCountSig.set(2);
    drawerOpenSig.set(false);
    itemsSig.set([]);

    configSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configSpy.getPublicBranding.and.returnValue(of(mockBranding));

    cartServiceSpy = jasmine.createSpyObj<CartService>(
      'CartService',
      ['loadCart', 'toggleDrawer', 'closeDrawer', 'updateQuantity', 'removeItem', 'clearError'],
      {
        itemCount: itemCountSig.asReadonly(),
        drawerOpen: drawerOpenSig.asReadonly(),
        items: itemsSig.asReadonly(),
        subtotal: subtotalSig.asReadonly(),
        hasStockIssues: hasStockIssuesSig.asReadonly(),
        loading: loadingSig.asReadonly(),
        updatingProductId: updatingProductIdSig.asReadonly(),
        error: errorSig.asReadonly(),
        currency: currencySig.asReadonly(),
      }
    );
    cartServiceSpy.loadCart.and.returnValue(of(null));

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BrandingService,
        ThemeService,
        { provide: ConfigService, useValue: configSpy },
        { provide: CartService, useValue: cartServiceSpy },
        { provide: PLATFORM_ID, useValue: 'browser' },
        TransferState,
      ],
      imports: [PublicShellComponent],
    });

    const brandingService = TestBed.inject(BrandingService);
    brandingService.load().subscribe();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(PublicShellComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe renderizar header, enlaces públicos (incluyendo Contacto), carrito, footer y botón flotante de WhatsApp', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('header')).toBeTruthy();
    expect(el.querySelector('main#main-content')).toBeTruthy();
    expect(el.querySelector('footer')).toBeTruthy();
    expect(el.querySelector('app-cart-drawer')).toBeTruthy();

    expect(el.textContent).toContain('JD Inversiones');
    expect(el.textContent).toContain('Inicio');
    expect(el.textContent).toContain('Catálogo');
    expect(el.textContent).toContain('Contacto');
    expect(el.textContent).toContain('Especialistas en tecnología móvil.');
    expect(el.textContent).toContain('Tegucigalpa, Honduras');

    expect(cartServiceSpy.loadCart).toHaveBeenCalledTimes(1);

    const badge = el.querySelector('[data-testid="header-cart-badge"]');
    expect(badge?.textContent?.trim()).toBe('2');

    const cartBtn = el.querySelector('[data-testid="header-cart-btn"]') as HTMLButtonElement;
    cartBtn.click();
    expect(cartServiceSpy.toggleDrawer).toHaveBeenCalled();

    const waBtn = el.querySelector('a[aria-label="Chatear por WhatsApp"]') as HTMLAnchorElement;
    expect(waBtn).toBeTruthy();
    expect(waBtn.href).toContain('https://wa.me/50499887766');
  });

  it('debe navegar a /catalogo?q=... al enviar búsqueda inline y cerrar menú móvil', () => {
    const navSpy = spyOn(router, 'navigate');
    component.mobileMenuOpen.set(true);
    component.searchQuery.set('  iPhone 15  ');

    component.onSearchSubmit();

    expect(component.mobileMenuOpen()).toBeFalse();
    expect(navSpy).toHaveBeenCalledWith(['/catalogo'], {
      queryParams: { q: 'iPhone 15' },
    });
  });

  it('debe ocultar el botón flotante de WhatsApp si no hay número configurado', () => {
    configSpy.getPublicBranding.and.returnValue(
      of({
        ...mockBranding,
        contact: { email: 'a@b.com', phone: null, whatsapp: null },
      })
    );
    TestBed.inject(BrandingService).refresh().subscribe();
    fixture.detectChanges();

    const waBtn = fixture.nativeElement.querySelector('a[aria-label="Chatear por WhatsApp"]');
    expect(waBtn).toBeNull();
  });
});
