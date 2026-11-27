import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';

import { DateRangeBarComponent, DateRangeValue } from './date-range-bar.component';

describe('DateRangeBarComponent', () => {
  let component: DateRangeBarComponent;
  let fixture: ComponentFixture<DateRangeBarComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DateRangeBarComponent],
      providers: [provideZonelessChangeDetection()],
    });

    fixture = TestBed.createComponent(DateRangeBarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe aplicar presets rápidos (Hoy, 7d, 30d, Este mes) y emitir el rango correspondiente', () => {
    const emitted: DateRangeValue[] = [];
    component.rangeChange.subscribe((v) => emitted.push(v));

    const ref = new Date(2026, 4, 15); // 2026-05-15

    component.applyPreset('today', ref);
    expect(emitted[0]).toEqual({ dateFrom: '2026-05-15', dateTo: '2026-05-15' });

    component.applyPreset('last7', ref);
    expect(emitted[1]).toEqual({ dateFrom: '2026-05-09', dateTo: '2026-05-15' });

    component.applyPreset('last30', ref);
    expect(emitted[2]).toEqual({ dateFrom: '2026-04-16', dateTo: '2026-05-15' });

    component.applyPreset('thisMonth', ref);
    expect(emitted[3]).toEqual({ dateFrom: '2026-05-01', dateTo: '2026-05-15' });
  });

  it('debe detectar rango inválido (dateFrom > dateTo) y no emitir cambios hasta corregirse', () => {
    const emitted: DateRangeValue[] = [];
    component.rangeChange.subscribe((v) => emitted.push(v));

    component.onFromChange('2026-05-20');
    component.onToChange('2026-05-10');
    fixture.detectChanges();

    expect(component.isInvalidRange()).toBeTrue();
    expect(emitted.length).toBe(1); // solo emitió el primer cambio válido
    expect(fixture.nativeElement.textContent).toContain('no puede ser posterior');

    component.onToChange('2026-05-25');
    fixture.detectChanges();

    expect(component.isInvalidRange()).toBeFalse();
    expect(emitted[1]).toEqual({ dateFrom: '2026-05-20', dateTo: '2026-05-25' });
  });

  it('debe limpiar ambas fechas al invocar clearDates()', () => {
    const emitted: DateRangeValue[] = [];
    component.rangeChange.subscribe((v) => emitted.push(v));

    component.onFromChange('2026-05-01');
    component.clearDates();
    fixture.detectChanges();

    expect(component.localFrom()).toBeNull();
    expect(component.localTo()).toBeNull();
    expect(emitted[emitted.length - 1]).toEqual({ dateFrom: null, dateTo: null });
  });
});
