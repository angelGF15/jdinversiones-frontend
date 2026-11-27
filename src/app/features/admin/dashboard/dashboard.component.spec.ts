import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';

import { DashboardComponent } from './dashboard.component';
import { AuthState } from '../../../core/auth/auth.state';
import { BrandsService } from '../../../core/services/brands/brands.service';
import { CategoriesService } from '../../../core/services/categories/categories.service';
import { DashboardService } from '../../../core/services/dashboard/dashboard.service';
import { SalesChannelsService } from '../../../core/services/sales-channels/sales-channels.service';
import { DashboardMetrics, DashboardSummary } from '../../../core/models/report.models';

describe('DashboardComponent', () => {
  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dashboardServiceSpy: jasmine.SpyObj<DashboardService>;
  let salesChannelsServiceSpy: jasmine.SpyObj<SalesChannelsService>;
  let categoriesServiceSpy: jasmine.SpyObj<CategoriesService>;
  let brandsServiceSpy: jasmine.SpyObj<BrandsService>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;
  let navigateSpy: jasmine.Spy;

  const mockSummary: DashboardSummary = {
    generatedAt: '2026-11-23T12:00:00.000Z',
    kpis: {
      activeProducts: 48,
      totalProducts: 55,
      availableUnits: 620,
      reservedUnits: 14,
      activeWarehouses: 2,
      inventoryCostValue: 185000,
      inventoryCommercialValue: 268000,
      monthlySalesRevenue: 92400,
      monthlySalesCount: 19,
      prevMonthlySalesRevenue: 80000,
      monthlySalesGrowthPct: 15.5,
      outOfStockCount: 2,
      lowStockCount: 4,
      noMovementCount: 3,
      totalAlertsCount: 9,
      pendingOrdersCount: 5,
      monthlyQuotesCount: 3,
      monthlyQuotesTotal: 14500,
    },
    thresholds: {
      lowStockThreshold: 5,
      noMovementThresholdDays: 30,
    },
    categoryDistribution: [
      {
        categoryId: 'cat-2',
        categoryName: 'Accesorios',
        productsCount: 18,
        unitsAvailable: 180,
        costValue: 35000,
        commercialValue: 55000,
        sharePct: 29,
      },
      {
        categoryId: 'cat-1',
        categoryName: 'Smartphones',
        productsCount: 30,
        unitsAvailable: 440,
        costValue: 150000,
        commercialValue: 213000,
        sharePct: 71,
      },
    ],
    alerts: [
      {
        type: 'no_movement',
        severity: 'info',
        productId: 'prod-3',
        sku: 'SKU-NOMOV',
        productName: 'Funda Clásica',
        categoryName: 'Accesorios',
        brandName: 'Belkin',
        stockAvailable: 12,
        thresholdValue: 30,
        daysWithoutMovement: 42,
        lastSaleDate: null,
        message: '42 días sin ventas',
      },
      {
        type: 'low_stock',
        severity: 'warning',
        productId: 'prod-2',
        sku: 'SKU-LOW',
        productName: 'Cargador 35W',
        categoryName: 'Accesorios',
        brandName: 'Anker',
        stockAvailable: 2,
        thresholdValue: 5,
        daysWithoutMovement: null,
        lastSaleDate: '2026-11-22T10:00:00.000Z',
        message: '2 unidades disponibles',
      },
      {
        type: 'out_of_stock',
        severity: 'danger',
        productId: 'prod-1',
        sku: 'SKU-OUT',
        productName: 'iPhone 16 Pro',
        categoryName: 'Smartphones',
        brandName: 'Apple',
        stockAvailable: 0,
        thresholdValue: 5,
        daysWithoutMovement: null,
        lastSaleDate: '2026-11-21T10:00:00.000Z',
        message: 'Agotado en almacenes',
      },
    ],
  };

  const mockMetrics: DashboardMetrics = {
    period: {
      dateFrom: '2026-10-25',
      dateTo: '2026-11-23',
    },
    thresholds: {
      lowStockThreshold: 5,
      noMovementThresholdDays: 30,
    },
    totals: {
      salesCount: 19,
      unitsSold: 32,
      revenue: 92400,
      cost: 61000,
      profit: 31400,
      avgTicket: 4863.16,
    },
    monthlyTrend: [
      {
        month: '2026-10',
        label: 'Oct 2026',
        salesCount: 15,
        unitsSold: 24,
        revenue: 80000,
        cost: 53000,
        profit: 27000,
      },
      {
        month: '2026-11',
        label: 'Nov 2026',
        salesCount: 19,
        unitsSold: 32,
        revenue: 92400,
        cost: 61000,
        profit: 31400,
      },
    ],
    topSellingProducts: [
      {
        productId: 'prod-1',
        sku: 'SKU-OUT',
        productName: 'iPhone 16 Pro',
        categoryName: 'Smartphones',
        brandName: 'Apple',
        unitsSold: 12,
        salesCount: 10,
        revenue: 60000,
        cost: 42000,
        profit: 18000,
        stockAvailable: 0,
      },
    ],
    leastSellingProducts: [
      {
        productId: 'prod-2',
        sku: 'SKU-LOW',
        productName: 'Cargador 35W',
        categoryName: 'Accesorios',
        brandName: 'Anker',
        unitsSold: 1,
        salesCount: 1,
        revenue: 950,
        cost: 500,
        profit: 450,
        stockAvailable: 2,
      },
    ],
    noMovementProducts: [
      {
        productId: 'prod-3',
        sku: 'SKU-NOMOV',
        productName: 'Funda Clásica',
        categoryName: 'Accesorios',
        brandName: 'Belkin',
        stockAvailable: 12,
        costValue: 1800,
        commercialValue: 3600,
        lastSaleDate: null,
        daysWithoutMovement: 42,
      },
    ],
    channelShare: [
      {
        channelId: 'ch-1',
        channelCode: 'store',
        channelName: 'Tienda Física',
        isActive: true,
        salesCount: 12,
        unitsSold: 20,
        revenue: 62400,
        avgTicket: 5200,
        sharePct: 67.5,
      },
      {
        channelId: 'ch-2',
        channelCode: 'whatsapp',
        channelName: 'WhatsApp',
        isActive: true,
        salesCount: 7,
        unitsSold: 12,
        revenue: 30000,
        avgTicket: 4285.71,
        sharePct: 32.5,
      },
    ],
    topBrands: [
      {
        brandId: 'br-1',
        brandName: 'Apple',
        salesCount: 10,
        unitsSold: 12,
        revenue: 60000,
        sharePct: 64.9,
      },
    ],
  };

  beforeEach(async () => {
    authStateSpy = jasmine.createSpyObj('AuthState', [
      'hasPermission',
      'hasAnyPermission',
    ]);
    Object.defineProperty(authStateSpy, 'fullName', { value: signal('Angel Flores') });
    Object.defineProperty(authStateSpy, 'userEmail', { value: signal('angel@jdinversiones.hn') });
    Object.defineProperty(authStateSpy, 'roles', { value: signal(['ADMINISTRADOR']) });
    Object.defineProperty(authStateSpy, 'permissions', {
      value: signal([
        'DASHBOARD_VIEW',
        'PRODUCT_VIEW',
        'PRODUCT_CREATE',
        'SALES_CREATE',
        'ORDER_VIEW',
        'REPORT_VIEW',
        'SALES_CHANNEL_VIEW',
        'CATEGORY_VIEW',
        'BRAND_VIEW',
      ]),
    });
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    dashboardServiceSpy = jasmine.createSpyObj('DashboardService', [
      'getSummary',
      'getMetrics',
      'exportMetrics',
      'triggerFileDownload',
    ]);
    dashboardServiceSpy.getSummary.and.returnValue(of(mockSummary));
    dashboardServiceSpy.getMetrics.and.returnValue(of(mockMetrics));

    salesChannelsServiceSpy = jasmine.createSpyObj('SalesChannelsService', ['listActive']);
    salesChannelsServiceSpy.listActive.and.returnValue(
      of([{ id: 'ch-1', name: 'Tienda Física', code: 'store', isActive: true }])
    );

    categoriesServiceSpy = jasmine.createSpyObj('CategoriesService', ['listParents']);
    categoriesServiceSpy.listParents.and.returnValue(
      of([
        {
          id: 'cat-1',
          name: 'Smartphones',
          slug: 'smartphones',
          description: null,
          parentId: null,
          imageUrl: null,
          displayOrder: 1,
          isActive: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ])
    );

    brandsServiceSpy = jasmine.createSpyObj('BrandsService', ['listActive']);
    brandsServiceSpy.listActive.and.returnValue(
      of([
        {
          id: 'br-1',
          name: 'Apple',
          slug: 'apple',
          description: null,
          logoUrl: null,
          isActive: true,
          productsCount: 10,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ])
    );

    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        provideRouter([]),
        { provide: AuthState, useValue: authStateSpy },
        { provide: DashboardService, useValue: dashboardServiceSpy },
        { provide: SalesChannelsService, useValue: salesChannelsServiceSpy },
        { provide: CategoriesService, useValue: categoriesServiceSpy },
        { provide: BrandsService, useValue: brandsServiceSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);

    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe cargar resumen, métricas y catálogos de filtros al inicializarse', () => {
    expect(component).toBeTruthy();
    expect(dashboardServiceSpy.getSummary).toHaveBeenCalledTimes(1);
    expect(dashboardServiceSpy.getMetrics).toHaveBeenCalledTimes(1);
    expect(salesChannelsServiceSpy.listActive).toHaveBeenCalledTimes(1);
    expect(categoriesServiceSpy.listParents).toHaveBeenCalledTimes(1);
    expect(brandsServiceSpy.listActive).toHaveBeenCalledTimes(1);

    const heading = fixture.nativeElement.querySelector('h1');
    expect(heading.textContent).toContain('Angel Flores');
    expect(component.isInitialLoading()).toBeFalse();
  });

  it('debe exponer los 5 KPIs reales, ordenar categorías por participación y priorizar alertas', () => {
    const kpis = component.kpiCards();
    expect(kpis.length).toBe(5);
    expect(kpis[0].title).toBe('Productos Activos');
    expect(kpis[0].value).toBe('48');
    expect(kpis[1].title).toBe('Productos Agotados');
    expect(kpis[1].value).toBe('2');
    expect(kpis[1].isDanger).toBeTrue();
    expect(kpis[2].title).toBe('Inventario Disponible');
    expect(kpis[2].value).toBe('620 uds');
    expect(kpis[3].title).toBe('Valor Total del Inventario');
    expect(kpis[3].value).toBe('L 185,000.00');
    expect(kpis[4].title).toBe('Ventas del Mes (HNL)');
    expect(kpis[4].value).toBe('L 92,400.00');
    expect(kpis[4].badgeText).toBe('+15.5% vs. mes ant.');

    const cats = component.sortedCategoryDistribution();
    expect(cats[0].categoryName).toBe('Smartphones');
    expect(cats[1].categoryName).toBe('Accesorios');

    const alerts = component.prioritizedAlerts();
    expect(alerts.map((a) => a.type)).toEqual(['out_of_stock', 'low_stock', 'no_movement']);

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Umbral stock bajo: ≤ 5 uds');
    expect(el.textContent).toContain('Sin movimiento: ≥ 30 días');
  });

  it('debe recargar resumen y métricas en paralelo al llamar refreshMetrics() y mostrar snackbar', () => {
    dashboardServiceSpy.getSummary.calls.reset();
    dashboardServiceSpy.getMetrics.calls.reset();

    component.refreshMetrics();

    expect(dashboardServiceSpy.getSummary).toHaveBeenCalledTimes(1);
    expect(dashboardServiceSpy.getMetrics).toHaveBeenCalledTimes(1);
    expect(component.isRefreshing()).toBeFalse();
    expect(snackBarSpy.open).toHaveBeenCalledWith(
      'Métricas sincronizadas en tiempo real.',
      'Cerrar',
      jasmine.any(Object)
    );
  });

  it('debe mostrar estado de error y permitir reintentar con retryLoad()', () => {
    dashboardServiceSpy.getSummary.and.returnValue(throwError(() => new Error('Network error')));
    component.summary.set(null);

    component.retryLoad();
    fixture.detectChanges();

    expect(component.errorMessage()).toContain('No se pudieron cargar los datos del dashboard');
    expect(fixture.nativeElement.textContent).toContain('Reintentar');
  });

  it('debe navegar a las rutas esperadas al hacer clic en KPIs y alertas', () => {
    const kpis = component.kpiCards();
    component.navigateToKpi(kpis[0]);
    expect(navigateSpy).toHaveBeenCalledWith(['/admin/inventory/products'], {
      queryParams: undefined,
    });

    component.navigateToKpi(kpis[1]);
    expect(navigateSpy).toHaveBeenCalledWith(['/admin/reports/inventory'], {
      queryParams: { stockStatus: 'out_of_stock' },
    });

    component.navigateToKpi(kpis[4]);
    expect(navigateSpy).toHaveBeenCalledWith(['/admin/reports/sales'], {
      queryParams: undefined,
    });

    const alerts = component.prioritizedAlerts();
    component.navigateToAlert(alerts[0]); // out_of_stock
    expect(navigateSpy).toHaveBeenCalledWith(['/admin/reports/inventory'], {
      queryParams: { stockStatus: 'out_of_stock', search: 'SKU-OUT' },
    });

    component.navigateToAlert(alerts[1]); // low_stock
    expect(navigateSpy).toHaveBeenCalledWith(['/admin/reports/inventory'], {
      queryParams: { stockStatus: 'low_stock', search: 'SKU-LOW' },
    });

    component.navigateToAlert(alerts[2]); // no_movement
    expect(navigateSpy).toHaveBeenCalledWith(['/admin/reports/products'], {
      queryParams: { tab: 'no-movement', search: 'SKU-NOMOV' },
    });
  });

  it('debe actualizar filtros por preset, rango personalizado, multi-selects y clearFilters()', () => {
    dashboardServiceSpy.getMetrics.calls.reset();

    component.selectDatePreset('7d');
    expect(component.activePreset()).toBe('7d');
    expect(dashboardServiceSpy.getMetrics).toHaveBeenCalledTimes(1);

    component.onMultiFilterChange('channels', ['ch-1']);
    component.onMultiFilterChange('categories', ['cat-1']);
    component.onMultiFilterChange('brands', ['br-1']);
    expect(component.currentFilters()).toEqual(
      jasmine.objectContaining({
        channelIds: ['ch-1'],
        categoryIds: ['cat-1'],
        brandIds: ['br-1'],
      })
    );
    expect(component.hasActiveFilters()).toBeTrue();

    component.onDateRangeChange('from', '2026-11-01');
    expect(component.activePreset()).toBe('custom');
    expect(component.dateFrom()).toBe('2026-11-01');

    component.clearFilters();
    expect(component.activePreset()).toBe('30d');
    expect(component.selectedChannelIds()).toEqual([]);
    expect(component.selectedCategoryIds()).toEqual([]);
    expect(component.selectedBrandIds()).toEqual([]);
    expect(component.hasActiveFilters()).toBeFalse();
  });

  it('debe exportar métricas a Excel y PDF usando DashboardService', () => {
    const mockXlsx = new Blob(['xlsx']);
    const mockPdf = new Blob(['pdf']);
    dashboardServiceSpy.exportMetrics.and.returnValues(
      of({ blob: mockXlsx, filename: 'dashboard-2026-11-23.xlsx' }),
      of({ blob: mockPdf, filename: 'dashboard-2026-11-23.pdf' })
    );

    component.exportMetrics('xlsx');
    expect(dashboardServiceSpy.exportMetrics).toHaveBeenCalledWith(
      component.currentFilters(),
      'xlsx'
    );
    expect(dashboardServiceSpy.triggerFileDownload).toHaveBeenCalledWith(
      mockXlsx,
      'dashboard-2026-11-23.xlsx'
    );

    component.exportMetrics('pdf');
    expect(dashboardServiceSpy.exportMetrics).toHaveBeenCalledWith(
      component.currentFilters(),
      'pdf'
    );
    expect(dashboardServiceSpy.triggerFileDownload).toHaveBeenCalledWith(
      mockPdf,
      'dashboard-2026-11-23.pdf'
    );
    expect(component.isExportingFormat()).toBeNull();
  });

  it('debe generar geometría SVG de tendencia mensual y donut de canales, y mostrar empty states cuando no hay datos', () => {
    expect(component.trendBars().length).toBe(2);
    expect(component.hasTrendSales()).toBeTrue();
    expect(component.channelDonutSlices().length).toBe(2);

    // Probar empty states
    component.summary.set({
      ...mockSummary,
      categoryDistribution: [],
      alerts: [],
    });
    component.metrics.set({
      ...mockMetrics,
      monthlyTrend: [],
      topSellingProducts: [],
      leastSellingProducts: [],
      noMovementProducts: [],
      channelShare: [],
      topBrands: [],
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Inventario saludable');
    expect(text).toContain('Sin ventas confirmadas para graficar la tendencia');
    expect(text).toContain('Sin ventas por canal en este período.');
    expect(text).toContain('Sin ventas por marca en el período seleccionado.');
    expect(text).toContain('No hay productos vendidos en el período seleccionado.');

    component.setProductTab('least');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(
      'No hay registros de productos menos vendidos'
    );

    component.setProductTab('no_movement');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(
      'Todos los productos filtrados tuvieron movimiento'
    );
  });
});
