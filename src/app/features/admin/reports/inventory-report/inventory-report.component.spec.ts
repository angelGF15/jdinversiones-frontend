import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';

import { InventoryReportComponent } from './inventory-report.component';
import { ReportsService } from '../../../../core/services/reports/reports.service';
import { CategoriesService } from '../../../../core/services/categories/categories.service';
import { BrandsService } from '../../../../core/services/brands/brands.service';
import { AuthState } from '../../../../core/auth/auth.state';
import { InventoryReportResponse } from '../../../../core/models/report.models';

describe('InventoryReportComponent', () => {
  let component: InventoryReportComponent;
  let fixture: ComponentFixture<InventoryReportComponent>;
  let reportsServiceSpy: jasmine.SpyObj<ReportsService>;
  let categoriesServiceSpy: jasmine.SpyObj<CategoriesService>;
  let brandsServiceSpy: jasmine.SpyObj<BrandsService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;

  const mockReport: InventoryReportResponse = {
    generatedAt: '2026-11-23T18:00:00.000Z',
    thresholds: {
      lowStockThreshold: 5,
      noMovementThresholdDays: 30,
    },
    summary: {
      totalProducts: 3,
      totalUnitsAvailable: 28,
      totalUnitsReserved: 4,
      totalCostValue: 112000,
      totalCommercialValue: 168500,
      inStockCount: 1,
      lowStockCount: 1,
      outOfStockCount: 1,
      lowStockThreshold: 5,
    },
    items: [
      {
        productId: 'p-1',
        sku: 'IPH-15-PM',
        productName: 'iPhone 15 Pro Max 256GB',
        categoryId: 'cat-1',
        categoryName: 'Smartphones',
        brandId: 'br-1',
        brandName: 'Apple',
        salePrice: 32500,
        avgUnitCost: 24000,
        unitsAvailable: 0,
        unitsReserved: 0,
        costValue: 0,
        commercialValue: 0,
        stockStatus: 'out_of_stock',
        warehousesCount: 0,
      },
      {
        productId: 'p-2',
        sku: 'CHG-35W',
        productName: 'Cargador Rápido 35W USB-C',
        categoryId: 'cat-2',
        categoryName: 'Accesorios',
        brandId: 'br-2',
        brandName: 'Anker',
        salePrice: 850,
        avgUnitCost: 420,
        unitsAvailable: 3,
        unitsReserved: 1,
        costValue: 1260,
        commercialValue: 2550,
        stockStatus: 'low_stock',
        warehousesCount: 1,
      },
    ],
  };

  function setupTestBed(initialQueryParams: Record<string, string> = {}, canExport = true): void {
    reportsServiceSpy = jasmine.createSpyObj('ReportsService', [
      'getInventoryReport',
      'exportInventoryReport',
      'triggerFileDownload',
    ]);
    categoriesServiceSpy = jasmine.createSpyObj('CategoriesService', ['list']);
    brandsServiceSpy = jasmine.createSpyObj('BrandsService', ['list']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).permissions = signal(
      canExport ? ['REPORT_VIEW', 'REPORT_EXPORT'] : ['REPORT_VIEW']
    );
    authStateSpy.hasPermission.and.callFake((perm: string) =>
      canExport ? true : perm !== 'REPORT_EXPORT'
    );
    authStateSpy.hasAnyPermission.and.returnValue(true);

    reportsServiceSpy.getInventoryReport.and.returnValue(of(mockReport));
    categoriesServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );
    brandsServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );

    TestBed.configureTestingModule({
      imports: [InventoryReportComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: ReportsService, useValue: reportsServiceSpy },
        { provide: CategoriesService, useValue: categoriesServiceSpy },
        { provide: BrandsService, useValue: brandsServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParams: initialQueryParams },
          },
        },
      ],
    });

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);

    fixture = TestBed.createComponent(InventoryReportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe hidratar ?stockStatus=out_of_stock desde queryParams y renderizar KPIs y umbral', () => {
    setupTestBed({ stockStatus: 'out_of_stock' });

    expect(component.stockStatus()).toBe('out_of_stock');
    expect(reportsServiceSpy.getInventoryReport).toHaveBeenCalledWith(
      jasmine.objectContaining({ stockStatus: 'out_of_stock' })
    );

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('iPhone 15 Pro Max 256GB');
    expect(text).toContain('IPH-15-PM');
    expect(text).toContain('≤ 5');
    expect(text).toContain('112,000.00');
    expect(text).toContain('168,500.00');
  });

  it('debe validar rango inválido minStock > maxStock sin disparar petición', () => {
    setupTestBed();
    reportsServiceSpy.getInventoryReport.calls.reset();

    component.onMinStockChange('20');
    component.onMaxStockChange('5');
    component.applyFilters();

    expect(component.rangeValidationError()).toContain('mayor');
    expect(reportsServiceSpy.getInventoryReport).not.toHaveBeenCalled();
  });

  it('debe limpiar filtros y recargar el reporte', () => {
    setupTestBed({ stockStatus: 'low_stock', search: 'iPhone' });
    reportsServiceSpy.getInventoryReport.calls.reset();

    component.clearFilters();

    expect(component.stockStatus()).toBe('');
    expect(component.search()).toBe('');
    expect(reportsServiceSpy.getInventoryReport).toHaveBeenCalledWith(
      jasmine.objectContaining({ stockStatus: null, search: null })
    );
  });

  it('debe exportar Excel y PDF cuando existe permiso REPORT_EXPORT', () => {
    setupTestBed({}, true);
    const mockBlob = new Blob(['test'], { type: 'application/octet-stream' });
    reportsServiceSpy.exportInventoryReport.and.returnValue(
      of({ blob: mockBlob, filename: 'reporte-inventario.xlsx' })
    );

    const btnXlsx = fixture.nativeElement.querySelector('[data-testid="btn-export-xlsx"]');
    const btnPdf = fixture.nativeElement.querySelector('[data-testid="btn-export-pdf"]');
    expect(btnXlsx).toBeTruthy();
    expect(btnPdf).toBeTruthy();

    component.onExport('xlsx');
    expect(reportsServiceSpy.exportInventoryReport).toHaveBeenCalledWith(jasmine.any(Object), 'xlsx');
    expect(reportsServiceSpy.triggerFileDownload).toHaveBeenCalledWith(
      mockBlob,
      'reporte-inventario.xlsx'
    );
    expect(snackBarSpy.open).toHaveBeenCalled();
  });

  it('debe ocultar botones de exportación si falta el permiso REPORT_EXPORT', () => {
    setupTestBed({}, false);

    const btnXlsx = fixture.nativeElement.querySelector('[data-testid="btn-export-xlsx"]');
    const btnPdf = fixture.nativeElement.querySelector('[data-testid="btn-export-pdf"]');
    expect(btnXlsx).toBeNull();
    expect(btnPdf).toBeNull();
  });

  it('debe mostrar mensaje de error cuando falla la carga del reporte', () => {
    setupTestBed();
    reportsServiceSpy.getInventoryReport.and.returnValue(
      throwError(() => ({ error: { message: 'Fallo al consultar inventario' } }))
    );

    component.retry();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Fallo al consultar inventario');
  });
});
