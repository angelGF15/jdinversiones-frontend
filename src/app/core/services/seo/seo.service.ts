import { Injectable, inject, DOCUMENT } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { BrandingService } from '../branding/branding.service';
import { PublicAvailabilityStatus } from '../../models/public-catalog.models';

export interface SeoConfig {
  title: string;
  description: string;
  image?: string | null;
  path?: string;
  type?: 'website' | 'product';
  noIndex?: boolean;
}

export interface ProductJsonLdData {
  name: string;
  description: string;
  sku: string;
  image?: string | null;
  brandName?: string | null;
  price: number;
  currencyCode: string;
  availabilityStatus: PublicAvailabilityStatus;
  url?: string;
}

const PRODUCT_JSONLD_SCRIPT_ID = 'jd-product-jsonld';

@Injectable({
  providedIn: 'root',
})
export class SeoService {
  private readonly document = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly brandingService = inject(BrandingService);

  /**
   * Actualiza el título, meta etiquetas Open Graph / Twitter Card, robots y link canonical
   * de forma segura para SSR y navegación SPA.
   */
  public updateTags(config: SeoConfig): void {
    const companyName = this.brandingService.companyName();
    const trimmedTitle = config.title.trim();
    const fullTitle = trimmedTitle.toLowerCase().includes(companyName.toLowerCase())
      ? trimmedTitle
      : `${trimmedTitle} | ${companyName}`;

    this.brandingService.setCustomTitleActive(true);
    this.title.setTitle(fullTitle);

    const description = config.description.trim();
    const type = config.type ?? 'website';
    const canonicalUrl = this.resolveCanonicalUrl(config.path);

    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: fullTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:type', content: type });
    this.meta.updateTag({ property: 'og:site_name', content: companyName });
    this.meta.updateTag({ property: 'og:url', content: canonicalUrl });

    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: fullTitle });
    this.meta.updateTag({ name: 'twitter:description', content: description });

    if (config.image) {
      this.meta.updateTag({ property: 'og:image', content: config.image });
      this.meta.updateTag({ name: 'twitter:image', content: config.image });
    } else {
      this.meta.removeTag("property='og:image'");
      this.meta.removeTag("name='twitter:image'");
    }

    if (config.noIndex) {
      this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    } else {
      this.meta.removeTag("name='robots'");
    }

    this.setCanonicalLink(canonicalUrl);
  }

  /**
   * Inserta o actualiza el bloque JSON-LD de Schema.org Product en <head>.
   */
  public setProductJsonLd(data: ProductJsonLdData): void {
    const head = this.document.head;
    if (!head) return;

    const availability = this.mapAvailabilitySchema(data.availabilityStatus);
    const offer: Record<string, unknown> = {
      '@type': 'Offer',
      priceCurrency: data.currencyCode,
      price: Number.isFinite(data.price) ? Number(data.price.toFixed(2)) : 0,
      availability,
    };

    if (data.url) {
      offer['url'] = data.url;
    }

    const schema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: data.name,
      description: data.description,
      sku: data.sku,
      offers: offer,
    };

    if (data.image) {
      schema['image'] = [data.image];
    }

    if (data.brandName) {
      schema['brand'] = {
        '@type': 'Brand',
        name: data.brandName,
      };
    }

    let script = head.querySelector<HTMLScriptElement>(`script#${PRODUCT_JSONLD_SCRIPT_ID}`);
    if (!script) {
      script = this.document.createElement('script');
      script.id = PRODUCT_JSONLD_SCRIPT_ID;
      script.type = 'application/ld+json';
      head.appendChild(script);
    }

    script.textContent = JSON.stringify(schema);
  }

  /**
   * Elimina el bloque JSON-LD de producto del <head> al salir de la vista de detalle.
   */
  public clearJsonLd(): void {
    const head = this.document.head;
    if (!head) return;

    const script = head.querySelector(`script#${PRODUCT_JSONLD_SCRIPT_ID}`);
    if (script) {
      script.remove();
    }
  }

  private setCanonicalLink(url: string): void {
    const head = this.document.head;
    if (!head) return;

    let canonical = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = this.document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      head.appendChild(canonical);
    }
    canonical.setAttribute('href', url);
  }

  private resolveCanonicalUrl(path?: string): string {
    const rawOrigin = this.document.location?.origin;
    const origin = rawOrigin && rawOrigin !== 'null' ? rawOrigin : '';

    if (path) {
      if (path.startsWith('http://') || path.startsWith('https://')) {
        return path;
      }
      const normalizedPath = path.startsWith('/') ? path : `/${path}`;
      return origin ? `${origin}${normalizedPath}` : normalizedPath;
    }

    return this.document.location?.href || origin || '/';
  }

  private mapAvailabilitySchema(status: PublicAvailabilityStatus): string {
    switch (status) {
      case 'out_of_stock':
        return 'https://schema.org/OutOfStock';
      case 'low_stock':
        return 'https://schema.org/LimitedAvailability';
      case 'in_stock':
      default:
        return 'https://schema.org/InStock';
    }
  }
}
