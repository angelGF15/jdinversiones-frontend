import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MatIconModule } from '@angular/material/icon';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import { buildWhatsAppUrl } from '../../../core/services/public-catalog/public-catalog.service';

const ALLOWED_MAPS_EMBED_PREFIX = 'https://www.google.com/maps/embed';

@Component({
  selector: 'app-contact-page',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule],
  templateUrl: './contact-page.component.html',
  styleUrls: ['./contact-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContactPageComponent implements OnInit {
  public readonly brandingService = inject(BrandingService);
  private readonly seoService = inject(SeoService);
  private readonly sanitizer = inject(DomSanitizer);

  public readonly whatsappUrl = computed(() =>
    buildWhatsAppUrl(
      this.brandingService.contact()?.whatsapp,
      `Hola ${this.brandingService.companyName()}, quiero recibir asesoría sobre sus productos y horarios.`
    )
  );

  public readonly hasSocialLinks = computed(
    () =>
      Boolean(this.brandingService.social()?.facebookUrl) ||
      Boolean(this.brandingService.social()?.instagramUrl)
  );

  public readonly googleMapsSearchUrl = computed(() => {
    const query = `${this.brandingService.companyName()} ${this.brandingService.companyAddress()}`.trim();
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  });

  /**
   * Prevención estricta XSS: únicamente permite iframes embebidos oficiales de Google Maps.
   */
  public readonly safeMapEmbedUrl = computed<SafeResourceUrl | null>(() => {
    const raw = this.brandingService.companyMapEmbedUrl()?.trim();
    if (!raw || !raw.startsWith(ALLOWED_MAPS_EMBED_PREFIX)) {
      return null;
    }
    return this.sanitizer.bypassSecurityTrustResourceUrl(raw);
  });

  public ngOnInit(): void {
    this.seoService.updateTags({
      title: 'Contacto',
      description: `Comunícate con ${this.brandingService.companyName()} por WhatsApp, teléfono o correo electrónico. Horarios de atención y ubicación en ${this.brandingService.companyAddress()}.`,
      path: '/contacto',
    });
  }
}
