import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';

import { ProductsReportComponent } from './products-report.component';
import { ReportsService } from '../../../../core/services/reports/reports.service';
import { CategoriesService } from '../../../../core/services/categories/categories.service';
import { BrandsService } from '../../../../core/services/brands/brands.service';
import { AuthState } from '../../../../core/auth/auth.state';
import { ProductsReportResponse } from '../../../../core/models/report.models';

describe('ProductsReportComponent', () => {
  let component: ProductsReportComponent;
  let fixture: ComponentFixture<ProductsReportComponent>;
  let reportsServiceSpy: jasmine.SpyObj<ReportsService>;
  let categoriesServiceSpy: jasmine.SpyObj<CategoriesService>;
  let brandsServiceSpy: jasmine.SpyObj<BrandsService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;

  const mockProductsReport: ProductsReportResponse = {
    period: {
      dateFrom: '2026-10-25T00:00:00.000Z',
      dateTo: '2026-11-23T23:59:59.000Z',
    },
    thresholds: {
      lowStockThreshold: 5,
      noMovementThresholdDays: 45,
    },
    appliedNoMovementDays: 45,
    sortBy: 'revenue',
    summary: {
      totalProductsEvaluated: 12,
      totalUnitsSold: 64,
      totalRevenue: 245000,
      totalCost: 162000,
      totalProfit: 83000,
      noMovementCount: 2,
    },
    topSelling: [
      {
        productId: 'p-1',
        sku: 'SAM-S24U',
        productName: 'Samsung Galaxy S24 Ultra',
        categoryId: 'cat-1',
        categoryName: 'Smartphones',
        brandId: 'br-1',
        brandName: 'Samsung',
        unitsSold: 10,
        salesCount: 9,
        revenue: 180000,
        cost: 120000,
        profit: 60000,
        marginPct: 33.3,
        stockAvailable: 8,
        lastSaleDate: '2026-11-22T10:00:00.000Z',
        daysWithoutMovement: 1,
      },
    ],
    leastSelling: [
      {
        productId: 'p-2',
        sku: 'CAB-USB-1M',
        productName: 'Cable USB-C 1m',
        categoryId: 'cat-2',
        categoryName: 'Accesorios',
        brandId: 'br-2',
        brandName: 'Baseus',
        unitsSold: 1,
        salesCount: 1,
        revenue: 250,
        cost: 100,
        profit: 150,
        marginPct: 60,
        stockAvailable: 25,
        lastSaleDate: '2026-11-10T10:00:00.000Z',
        daysWithoutMovement: 13,
      },
    ],
    noMovement: [
      {
        productId: 'p-3',
        sku: 'AUD-OLD-01',
        productName: 'Audífonos Wired Clásicos',
        categoryName: 'Audio',
        brandName: 'Sony',
        stockAvailable: 14,
        costValue: 7000,
        commercialValue: 12600,
        lastSaleDate: '2026-09-15T10:00:00.000Z',
        daysWithoutMovement: 69,
      },
    ],
  };

  function setupTestBed(initialQueryParams: Record<string, string> = {}): void {
    reportsServiceSpy = jasmine.createSpyObj('ReportsService', [
      'getProductsReport',
      'exportProductsReport',
      'triggerFileDownload',
    ]);
    categoriesServiceSpy = jasmine.createSpyObj('CategoriesService', ['list']);
    brandsServiceSpy = jasmine.createSpyObj('BrandsService', ['list']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).permissions = signal(['REPORT_VIEW', 'REPORT_EXPORT']);
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    reportsServiceSpy.getProductsReport.and.returnValue(of(mockProductsReport));
    categoriesServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );
    brandsServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );

    TestBed.configureTestingModule({
      imports: [ProductsReportComponent],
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

    fixture = TestBed.createComponent(ProductsReportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe abrir directamente la pestaña no-movement cuando llega ?tab=no-movement desde Dashboard', () => {
    setupTestBed({ tab: 'no-movement' });

    expect(component.activeTab()).toBe('no-movement');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Audífonos Wired Clásicos');
    expect(text).toContain('69 días');
    expect(text).toContain('45 días');
  });

  it('debe mostrar pestañas Más Vendidos y Menos Vendidos y permitir ordenamiento por unidades', () => {
    setupTestBed();
    const textTop = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(textTop).toContain('Samsung Galaxy S24 Ultra');
    expect(textTop).toContain('245,000.00');

    component.setActiveTab('least-selling');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Cable USB-C 1m');

    reportsServiceSpy.getProductsReport.calls.reset();
    component.onSortByChange('units');
    expect(reportsServiceSpy.getProductsReport).toHaveBeenCalledWith(
      jasmine.objectContaining({ sortBy: 'units' })
    );
  });

  it('debe enviar noMovementDays personalizado al aplicar filtros y validar valores inválidos', () => {
    setupTestBed();
    reportsServiceSpy.getProductsReport.calls.reset();

    component.onNoMovementDaysChange('0');
    component.applyFilters();
    expect(component.validationError()).toContain('entre 1 y 3650');
    expect(reportsServiceSpy.getProductsReport).not.toHaveBeenCalled();

    component.onNoMovementDaysChange('60');
    component.applyFilters();
    expect(component.validationError()).toBeNull();
    expect(reportsServiceSpy.getProductsReport).toHaveBeenCalledWith(
      jasmine.objectContaining({ noMovementDays: 60 })
    );
  });

  it('debe exportar Excel y disparar triggerFileDownload', () => {
    setupTestBed();
    const xlsxBlob = new Blob(['xlsx'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    reportsServiceSpy.exportProductsReport.and.returnValue(
      of({ blob: xlsxBlob, filename: 'reporte-productos.xlsx' })
    );

    component.onExport('xlsx');

    expect(reportsServiceSpy.exportProductsReport).toHaveBeenCalledWith(jasmine.any(Object), 'xlsx');
    expect(reportsServiceSpy.triggerFileDownload).toHaveBeenCalledWith(
      xlsxBlob,
      'reporte-productos.xlsx'
    );
  });
});
