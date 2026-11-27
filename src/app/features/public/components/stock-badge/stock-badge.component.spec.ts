import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { StockBadgeComponent } from './stock-badge.component';

describe('StockBadgeComponent', () => {
  let fixture: ComponentFixture<StockBadgeComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
      imports: [StockBadgeComponent],
    });
    fixture = TestBed.createComponent(StockBadgeComponent);
  });

  it('debe renderizar estado in_stock sin conteo por defecto', () => {
    fixture.componentRef.setInput('status', 'in_stock');
    fixture.componentRef.setInput('stock', 12);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Disponible');
    expect(text).not.toContain('(12)');
    expect(fixture.nativeElement.querySelector('span')?.className).toContain('emerald');
  });

  it('debe incluir la cantidad cuando showCount es true y stock > 0', () => {
    fixture.componentRef.setInput('status', 'low_stock');
    fixture.componentRef.setInput('stock', 3);
    fixture.componentRef.setInput('showCount', true);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Últimas unidades (3)');
    expect(fixture.nativeElement.querySelector('span')?.className).toContain('amber');
  });

  it('debe renderizar Agotado sin conteo cuando out_of_stock y stock es 0', () => {
    fixture.componentRef.setInput('status', 'out_of_stock');
    fixture.componentRef.setInput('stock', 0);
    fixture.componentRef.setInput('showCount', true);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Agotado');
    expect(text).not.toContain('(0)');
    expect(fixture.nativeElement.querySelector('span')?.className).toContain('rose');
  });
});
