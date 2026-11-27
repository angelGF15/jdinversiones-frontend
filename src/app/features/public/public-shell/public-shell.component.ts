import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { ThemeService } from '../../../core/services/theme/theme.service';
import { CartService } from '../../../core/services/cart/cart.service';
import { buildWhatsAppUrl } from '../../../core/services/public-catalog/public-catalog.service';
import { CartDrawerComponent } from '../components/cart-drawer/cart-drawer.component';

@Component({
  selector: 'app-public-shell',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, MatIconModule, CartDrawerComponent],
  templateUrl: './public-shell.component.html',
  styleUrls: ['./public-shell.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicShellComponent implements OnInit {
  public readonly brandingService = inject(BrandingService);
  public readonly themeService = inject(ThemeService);
  public readonly cartService = inject(CartService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  public readonly mobileMenuOpen = signal(false);
  public readonly searchQuery = signal('');
  public readonly currentYear = new Date().getFullYear();

  public readonly whatsappUrl = computed(() =>
    buildWhatsAppUrl(
      this.brandingService.contact()?.whatsapp,
      `Hola ${this.brandingService.companyName()}, me gustaría recibir asesoría sobre sus productos disponibles.`
    )
  );

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        this.mobileMenuOpen.set(false);
      });
  }

  public ngOnInit(): void {
    if (this.isBrowser) {
      this.cartService.loadCart().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    }
  }

  public toggleMobileMenu(): void {
    this.mobileMenuOpen.update((open) => !open);
  }

  public closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  public onSearchSubmit(): void {
    const trimmed = this.searchQuery().trim();
    this.mobileMenuOpen.set(false);
    this.router.navigate(['/catalogo'], {
      queryParams: trimmed ? { q: trimmed } : {},
    });
  }

  public onLogoError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img && !img.src.endsWith('logo.svg')) {
      img.src = 'logo.svg';
    }
  }
}
