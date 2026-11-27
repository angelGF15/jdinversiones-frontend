import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, DOCUMENT, PLATFORM_ID, TransferState } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { of } from 'rxjs';
import { SeoService } from './seo.service';
import { BrandingService } from '../branding/branding.service';
import { ConfigService } from '../config/config.service';

describe('SeoService', () => {
  let service: SeoService;
  let titleService: Title;
  let metaService: Meta;
  let brandingService: BrandingService;
  let doc: Document;

  beforeEach(() => {
    const configSpy = jasmine.createSpyObj('ConfigService', ['getPublicBranding']);
    configSpy.getPublicBranding.and.returnValue(
      of({
        brand: {
          name: 'JD Inversiones',
          tagline: 'Tienda y Centro Técnico',
          logoUrl: null,
          primaryColor: '#032EDD',
        },
        contact: { email: null, phone: null, whatsapp: null },
        social: { facebookUrl: null, instagramUrl: null },
      })
    );

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        SeoService,
        BrandingService,
        { provide: ConfigService, useValue: configSpy },
        { provide: PLATFORM_ID, useValue: 'browser' },
        TransferState,
      ],
    });

    service = TestBed.inject(SeoService);
    titleService = TestBed.inject(Title);
    metaService = TestBed.inject(Meta);
    brandingService = TestBed.inject(BrandingService);
    doc = TestBed.inject(DOCUMENT);
  });

  afterEach(() => {
    service.clearJsonLd();
    doc.head.querySelectorAll('link[rel="canonical"]').forEach((el) => el.remove());
    metaService.removeTag("name='description'");
    metaService.removeTag("property='og:title'");
    metaService.removeTag("property='og:description'");
    metaService.removeTag("property='og:type'");
    metaService.removeTag("property='og:site_name'");
    metaService.removeTag("property='og:image'");
    metaService.removeTag("property='og:url'");
    metaService.removeTag("name='twitter:card'");
    metaService.removeTag("name='twitter:title'");
    metaService.removeTag("name='twitter:description'");
    metaService.removeTag("name='twitter:image'");
    metaService.removeTag("name='robots'");
  });

  it('debe actualizar título, Open Graph, Twitter Card y link canonical sin duplicados', () => {
    spyOn(brandingService, 'setCustomTitleActive').and.callThrough();

    service.updateTags({
      title: 'Catálogo de Smartphones',
      description: 'Explora teléfonos disponibles con garantía real.',
      image: 'https://cdn.example.com/hero.webp',
      path: '/catalogo',
      type: 'website',
    });

    expect(brandingService.setCustomTitleActive).toHaveBeenCalledWith(true);
    expect(titleService.getTitle()).toBe('Catálogo de Smartphones | JDinversiones');
    expect(metaService.getTag("name='description'")?.content).toBe(
      'Explora teléfonos disponibles con garantía real.'
    );
    expect(metaService.getTag("property='og:title'")?.content).toBe(
      'Catálogo de Smartphones | JDinversiones'
    );
    expect(metaService.getTag("property='og:image'")?.content).toBe(
      'https://cdn.example.com/hero.webp'
    );
    expect(metaService.getTag("name='twitter:card'")?.content).toBe('summary_large_image');

    // Segunda llamada actualiza el mismo canonical sin duplicar la etiqueta
    service.updateTags({
      title: 'JDinversiones - Inicio',
      description: 'Descripción actualizada',
      path: '/',
      noIndex: true,
    });

    expect(titleService.getTitle()).toBe('JDinversiones - Inicio');
    expect(doc.head.querySelectorAll('link[rel="canonical"]').length).toBe(1);
    expect(doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toContain('/');
    expect(metaService.getTag("property='og:image'")).toBeNull();
    expect(metaService.getTag("name='robots'")?.content).toBe('noindex, nofollow');
  });

  it('debe insertar, actualizar y eliminar el script JSON-LD de producto', () => {
    service.setProductJsonLd({
      name: 'iPhone 15 Pro',
      description: 'Titanio natural 256GB',
      sku: 'APL-15P-256',
      image: 'https://cdn.example.com/15p.webp',
      brandName: 'Apple',
      price: 28990,
      currencyCode: 'HNL',
      availabilityStatus: 'in_stock',
      url: 'https://jdinversiones.com/productos/iphone-15-pro',
    });

    const scripts = doc.head.querySelectorAll('script#jd-product-jsonld');
    expect(scripts.length).toBe(1);
    const parsed = JSON.parse(scripts[0].textContent || '{}');
    expect(parsed['@type']).toBe('Product');
    expect(parsed.sku).toBe('APL-15P-256');
    expect(parsed.brand.name).toBe('Apple');
    expect(parsed.offers.priceCurrency).toBe('HNL');
    expect(parsed.offers.price).toBe(28990);
    expect(parsed.offers.availability).toBe('https://schema.org/InStock');

    service.setProductJsonLd({
      name: 'iPhone 15 Pro',
      description: 'Titanio natural 256GB',
      sku: 'APL-15P-256',
      price: 28990,
      currencyCode: 'HNL',
      availabilityStatus: 'out_of_stock',
    });
    expect(doc.head.querySelectorAll('script#jd-product-jsonld').length).toBe(1);
    const updated = JSON.parse(
      doc.head.querySelector('script#jd-product-jsonld')?.textContent || '{}'
    );
    expect(updated.offers.availability).toBe('https://schema.org/OutOfStock');

    service.clearJsonLd();
    expect(doc.head.querySelector('script#jd-product-jsonld')).toBeNull();
  });
});
