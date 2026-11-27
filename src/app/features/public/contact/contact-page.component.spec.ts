import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID, TransferState, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ContactPageComponent } from './contact-page.component';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { ConfigService } from '../../../core/services/config/config.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import { PublicBranding } from '../../../core/models/config.models';

describe('ContactPageComponent', () => {
  let fixture: ComponentFixture<ContactPageComponent>;
  let brandingService: BrandingService;
  let seoSpy: jasmine.SpyObj<SeoService>;

  const baseBranding: PublicBranding = {
    brand: {
      name: 'JDinversiones',
      tagline: 'Tienda y Centro Técnico',
      logoUrl: null,
      primaryColor: '#032EDD',
    },
    contact: {
      email: 'hola@jdinversiones.hn',
      phone: '+504 2200-1100',
      whatsapp: '9988-7766',
    },
    social: {
      facebookUrl: 'https://facebook.com/jdinversiones',
      instagramUrl: 'https://instagram.com/jdinversiones',
    },
    storefront: {
      heroTitle: 'Hero',
      heroSubtitle: 'Sub',
      heroCtaLabel: 'Ver',
      about: 'Especialistas en tecnología móvil.',
      address: 'Tegucigalpa, Boulevard Morazán',
      hours: 'Lun - Vie: 8:30 AM - 6:00 PM\nSáb: 9:00 AM - 2:00 PM',
      mapEmbedUrl: 'https://www.google.com/maps/embed?pb=!1m18!1m12',
    },
  };

  function setup(branding: PublicBranding): void {
    seoSpy = jasmine.createSpyObj<SeoService>('SeoService', ['updateTags']);
    const configSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configSpy.getPublicBranding.and.returnValue(of(branding));

    TestBed.configureTestingModule({
      imports: [ContactPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BrandingService,
        { provide: ConfigService, useValue: configSpy },
        { provide: SeoService, useValue: seoSpy },
        { provide: PLATFORM_ID, useValue: 'browser' },
        TransferState,
      ],
    });

    brandingService = TestBed.inject(BrandingService);
    brandingService.load().subscribe();
    fixture = TestBed.createComponent(ContactPageComponent);
    fixture.detectChanges();
  }

  it('debe mostrar canales de contacto, horarios, dirección, SEO e iframe seguro de Google Maps', () => {
    setup(baseBranding);

    expect(seoSpy.updateTags).toHaveBeenCalledWith(
      jasmine.objectContaining({
        title: 'Contacto',
        path: '/contacto',
      })
    );

    const el: HTMLElement = fixture.nativeElement;
    const waLink = el.querySelector('[data-testid="contact-card-whatsapp"]') as HTMLAnchorElement;
    const phoneLink = el.querySelector('[data-testid="contact-card-phone"]') as HTMLAnchorElement;
    const emailLink = el.querySelector('[data-testid="contact-card-email"]') as HTMLAnchorElement;

    expect(waLink?.href).toContain('https://wa.me/50499887766');
    expect(phoneLink?.getAttribute('href')).toBe('tel:+504 2200-1100');
    expect(emailLink?.getAttribute('href')).toBe('mailto:hola@jdinversiones.hn');
    expect(el.querySelector('[data-testid="contact-social-facebook"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="contact-social-instagram"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="contact-company-address"]')?.textContent).toContain(
      'Tegucigalpa, Boulevard Morazán'
    );
    expect(el.querySelector('[data-testid="contact-company-hours"]')?.textContent).toContain(
      'Lun - Vie'
    );
    expect(el.querySelector('[data-testid="contact-map-iframe"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="contact-map-fallback"]')).toBeNull();
  });

  it('debe rechazar URLs de mapa no permitidas (prevención XSS) y mostrar tarjeta fallback a Google Maps', () => {
    setup({
      ...baseBranding,
      storefront: {
        ...baseBranding.storefront!,
        mapEmbedUrl: 'javascript:alert(1)',
      },
    });

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="contact-map-iframe"]')).toBeNull();
    expect(el.querySelector('[data-testid="contact-map-fallback"]')).toBeTruthy();

    const mapsLink = el.querySelector('[data-testid="contact-google-maps-link"]') as HTMLAnchorElement;
    expect(mapsLink?.href).toContain('https://www.google.com/maps/search/?api=1&query=');
  });

  it('debe rechazar iframes de dominios externos aunque sean https', () => {
    setup({
      ...baseBranding,
      storefront: {
        ...baseBranding.storefront!,
        mapEmbedUrl: 'https://evil.example.com/embed',
      },
    });

    expect(fixture.componentInstance.safeMapEmbedUrl()).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="contact-map-iframe"]')).toBeNull();
  });
});
