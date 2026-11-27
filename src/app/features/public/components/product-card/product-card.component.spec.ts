import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { ProductCardComponent } from './product-card.component';
import { PublicProductCard } from '../../../../core/models/public-catalog.models';

describe('ProductCardComponent', () => {
  let fixture: ComponentFixture<ProductCardComponent>;

  const mockProduct: PublicProductCard = {
    id: 'prod-1',
    sku: 'SAM-S24U-256',
    name: 'Samsung Galaxy S24 Ultra 256GB Titanium',
    slug: 'samsung-galaxy-s24-ultra-256gb',
    shortDescription: 'Pantalla AMOLED 2X y S Pen integrado.',
    price: 32500,
    isFeatured: true,
    categoryId: 'cat-1',
    categoryName: 'Smartphones',
    categorySlug: 'smartphones',
    brandId: 'brand-1',
    brandName: 'Samsung',
    brandSlug: 'samsung',
    primaryImageUrl: 'https://cdn.example.com/s24-1.webp',
    secondaryImageUrl: 'https://cdn.example.com/s24-2.webp',
    stockAvailable: 6,
    availabilityStatus: 'in_stock',
    createdAt: '2026-11-01T00:00:00Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([])],
      imports: [ProductCardComponent],
    });
    fixture = TestBed.createComponent(ProductCardComponent);
  });

  it('debe renderizar marca, título, precio formateado, badge y enlace al detalle', () => {
    fixture.componentRef.setInput('product', mockProduct);
    fixture.componentRef.setInput('currencySymbol', 'L');
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/productos/samsung-galaxy-s24-ultra-256gb');

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Samsung');
    expect(text).toContain('Samsung Galaxy S24 Ultra 256GB Titanium');
    expect(text).toContain('L 32,500.00');
    expect(text).toContain('Disponible');

    const imgs = fixture.nativeElement.querySelectorAll('img');
    expect(imgs.length).toBe(2);
  });

  it('debe mostrar fallback SVG limpio cuando no hay primaryImageUrl', () => {
    fixture.componentRef.setInput('product', {
      ...mockProduct,
      primaryImageUrl: null,
      secondaryImageUrl: null,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('img').length).toBe(0);
    expect(fixture.nativeElement.querySelector('svg')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Sin imagen');
  });

  it('debe soportar la variante bento-featured mostrando descripción corta y etiqueta destacado', () => {
    fixture.componentRef.setInput('product', mockProduct);
    fixture.componentRef.setInput('variant', 'bento-featured');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Destacado');
    expect(text).toContain('Pantalla AMOLED 2X y S Pen integrado.');
  });
});
