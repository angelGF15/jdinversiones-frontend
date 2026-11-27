import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideZonelessChangeDetection, PLATFORM_ID, TransferState } from '@angular/core';
import { of, throwError } from 'rxjs';
import { BrandingService } from './branding.service';
import { ConfigService } from '../config/config.service';
import { PublicBranding } from '../../models/config.models';

describe('BrandingService', () => {
  let service: BrandingService;
  let configServiceSpy: jasmine.SpyObj<ConfigService>;
  let titleServiceSpy: jasmine.SpyObj<Title>;

  const mockBranding: PublicBranding = {
    brand: {
      name: 'Mi Empresa Custom',
      tagline: 'Soluciones Tecnológicas',
      logoUrl: 'https://cdn.example.com/logo.webp',
      primaryColor: '#10B981',
    },
    contact: {
      email: 'info@empresa.com',
      phone: '+504 9999-9999',
      whatsapp: '+504 9999-9999',
    },
    social: {
      facebookUrl: 'https://facebook.com/empresa',
      instagramUrl: 'https://instagram.com/empresa',
    },
  };

  beforeEach(() => {
    configServiceSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configServiceSpy.getPublicBranding.and.returnValue(of(mockBranding));

    titleServiceSpy = jasmine.createSpyObj('Title', ['setTitle']);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        BrandingService,
        { provide: ConfigService, useValue: configServiceSpy },
        { provide: Title, useValue: titleServiceSpy },
        { provide: PLATFORM_ID, useValue: 'browser' },
        TransferState,
      ],
    });

    service = TestBed.inject(BrandingService);
  });

  it('debe crearse con valores por defecto cuando no hay branding cargado', () => {
    expect(service).toBeTruthy();
    expect(service.companyName()).toBe('JDinversiones');
    expect(service.tagline()).toBe('Tienda y Centro Técnico');
    expect(service.logoUrl()).toBe('logo.svg');
    expect(service.primaryColor()).toBe('#032EDD');
  });

  it('debe cargar el branding público mediante load() y actualizar las señales computadas', (done) => {
    service.load().subscribe((result) => {
      expect(result).toEqual(mockBranding);
      expect(service.branding()).toEqual(mockBranding);
      expect(service.companyName()).toBe('Mi Empresa Custom');
      expect(service.tagline()).toBe('Soluciones Tecnológicas');
      expect(service.logoUrl()).toContain('https://cdn.example.com/logo.webp?v=');
      expect(service.primaryColor()).toBe('#10B981');
      expect(service.contact()?.email).toBe('info@empresa.com');
      expect(service.social()?.facebookUrl).toBe('https://facebook.com/empresa');
      done();
    });
  });

  it('debe manejar errores de red en load() devolviendo null sin romper la aplicación', (done) => {
    configServiceSpy.getPublicBranding.and.returnValue(throwError(() => new Error('Network error')));

    service.load().subscribe((result) => {
      expect(result).toBeNull();
      // Debe conservar los fallbacks
      expect(service.companyName()).toBe('JDinversiones');
      done();
    });
  });

  it('debe aplicar el color primario en documentElement y localStorage al llamar applyPrimaryColor', () => {
    spyOn(localStorage, 'setItem');
    service.applyPrimaryColor('#F59E0B', true);

    const rootStyle = document.documentElement.style;
    expect(rootStyle.getPropertyValue('--primary-500')).toBeTruthy();
    expect(localStorage.setItem).toHaveBeenCalledWith('jd_brand_primary', '#F59E0B');

    const styleEl = document.getElementById('mat-sys-dynamic-tokens');
    expect(styleEl).toBeTruthy();
    expect(styleEl?.textContent).toContain('--mat-sys-primary: #f59e0b;');
  });

  it('debe refrescar branding con refresh()', (done) => {
    const updatedBranding: PublicBranding = {
      ...mockBranding,
      brand: { ...mockBranding.brand, name: 'Nombre Refrescado' },
    };
    configServiceSpy.getPublicBranding.and.returnValue(of(updatedBranding));

    service.refresh().subscribe((data) => {
      expect(data?.brand?.name).toBe('Nombre Refrescado');
      expect(service.companyName()).toBe('Nombre Refrescado');
      done();
    });
  });

  it('debe actualizar de forma inmediata y optimista el branding con patchBrandLocally()', () => {
    service.patchBrandLocally({
      name: 'Super Inversiones',
      tagline: 'Tecnología Avanzada',
      logoUrl: 'https://cdn.example.com/nuevo-logo.png',
      primaryColor: '#8B5CF6',
    });

    expect(service.companyName()).toBe('Super Inversiones');
    expect(service.tagline()).toBe('Tecnología Avanzada');
    expect(service.logoUrl()).toContain('https://cdn.example.com/nuevo-logo.png?v=');
    expect(service.primaryColor()).toBe('#8B5CF6');
  });

  it('debe retornar logo.svg sin parámetro de versión cuando no hay logo personalizado', () => {
    service.patchBrandLocally({ logoUrl: null });
    expect(service.logoUrl()).toBe('logo.svg');
  });

  it('debe aplicar el color primario con animación de transición si animate es true', () => {
    if ('startViewTransition' in document) {
      spyOn<any>(document, 'startViewTransition').and.callFake((cb: () => void) => {
        cb();
        return {};
      });
    }
    service.applyPrimaryColor('#10B981', true, true);
    const rootStyle = document.documentElement.style;
    expect(rootStyle.getPropertyValue('--primary-500')).toBeTruthy();
  });

  it('debe exponer valores fallback para storefront y moneda cuando no vienen en branding', () => {
    expect(service.heroTitle()).toBe('Tecnología móvil y respaldo técnico en un solo lugar');
    expect(service.heroSubtitle()).toBe(
      'Dispositivos seleccionados, accesorios originales y asesoría directa por WhatsApp con inventario en tiempo real.'
    );
    expect(service.heroCtaLabel()).toBe('Explorar catálogo');
    expect(service.companyAbout()).toBeTruthy();
    expect(service.companyAddress()).toBe('Honduras');
    expect(service.companyHours()).toBeNull();
    expect(service.companyMapEmbedUrl()).toBeNull();
    expect(service.currencyCode()).toBe('HNL');
    expect(service.currencySymbol()).toBe('L');
  });

  it('debe reflejar storefront y moneda personalizados cuando vienen en GET /config/public', (done) => {
    const richBranding: PublicBranding = {
      ...mockBranding,
      storefront: {
        heroTitle: 'Smartphones Garantizados',
        heroSubtitle: 'Entrega inmediata en todo el país',
        heroCtaLabel: 'Ver equipos',
        about: 'Más de 10 años de respaldo técnico.',
        address: 'Tegucigalpa, Honduras',
        hours: 'Lun–Sáb: 8:00 AM – 6:00 PM',
        mapEmbedUrl: 'https://www.google.com/maps/embed?pb=!1m18',
      },
      currency: {
        code: 'USD',
        symbol: '$',
      },
    };
    configServiceSpy.getPublicBranding.and.returnValue(of(richBranding));

    service.load().subscribe(() => {
      expect(service.heroTitle()).toBe('Smartphones Garantizados');
      expect(service.heroSubtitle()).toBe('Entrega inmediata en todo el país');
      expect(service.heroCtaLabel()).toBe('Ver equipos');
      expect(service.companyAbout()).toBe('Más de 10 años de respaldo técnico.');
      expect(service.companyAddress()).toBe('Tegucigalpa, Honduras');
      expect(service.companyHours()).toBe('Lun–Sáb: 8:00 AM – 6:00 PM');
      expect(service.companyMapEmbedUrl()).toBe('https://www.google.com/maps/embed?pb=!1m18');
      expect(service.currencyCode()).toBe('USD');
      expect(service.currencySymbol()).toBe('$');
      done();
    });
  });

  it('no debe sobrescribir el título cuando customPageTitleActive está activo', () => {
    TestBed.flushEffects();
    titleServiceSpy.setTitle.calls.reset();

    service.setCustomTitleActive(true);
    service.patchBrandLocally({ name: 'Marca Pública' });
    TestBed.flushEffects();

    expect(titleServiceSpy.setTitle).not.toHaveBeenCalled();

    service.setCustomTitleActive(false);
    TestBed.flushEffects();

    expect(titleServiceSpy.setTitle).toHaveBeenCalledWith('Marca Pública - Tienda y Centro Técnico');
  });
});
