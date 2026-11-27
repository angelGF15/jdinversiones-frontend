import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DashboardService } from './dashboard.service';
import { environment } from '../../../../environments/environment';
import { DashboardMetrics, DashboardSummary } from '../../models/report.models';

describe('DashboardService', () => {
  let service: DashboardService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/dashboard`;

  const mockSummary: DashboardSummary = {
    generatedAt: '2026-11-23T12:00:00.000Z',
    kpis: {
      activeProducts: 120,
      totalProducts: 135,
      availableUnits: 1450,
      reservedUnits: 25,
      activeWarehouses: 3,
      inventoryCostValue: 420000,
      inventoryCommercialValue: 615000,
      monthlySalesRevenue: 185000,
      monthlySalesCount: 42,
      prevMonthlySalesRevenue: 150000,
      monthlySalesGrowthPct: 23.33,
      outOfStockCount: 4,
      lowStockCount: 7,
      noMovementCount: 9,
      totalAlertsCount: 20,
      pendingOrdersCount: 3,
      monthlyQuotesCount: 5,
      monthlyQuotesTotal: 32000,
    },
    thresholds: {
      lowStockThreshold: 5,
      noMovementThresholdDays: 30,
    },
    categoryDistribution: [
      {
        categoryId: 'cat-1',
        categoryName: 'Smartphones',
        productsCount: 40,
        unitsAvailable: 500,
        costValue: 200000,
        commercialValue: 290000,
        sharePct: 47.15,
      },
    ],
    alerts: [
      {
        type: 'out_of_stock',
        severity: 'danger',
        productId: 'prod-1',
        sku: 'APL-IP16',
        productName: 'iPhone 16 Pro',
        categoryName: 'Smartphones',
        brandName: 'Apple',
        stockAvailable: 0,
        thresholdValue: 5,
        daysWithoutMovement: null,
        lastSaleDate: '2026-11-20T10:00:00.000Z',
        message: 'Sin existencias disponibles',
      },
    ],
  };

  const mockMetrics: DashboardMetrics = {
    period: {
      dateFrom: '2026-11-01T00:00:00.000Z',
      dateTo: '2026-11-23T23:59:59.999Z',
    },
    thresholds: {
      lowStockThreshold: 5,
      noMovementThresholdDays: 30,
    },
    totals: {
      salesCount: 42,
      unitsSold: 68,
      revenue: 185000,
      cost: 120000,
      profit: 65000,
      avgTicket: 4404.76,
    },
    monthlyTrend: [
      {
        month: '2026-11',
        label: 'Nov 2026',
        salesCount: 42,
        unitsSold: 68,
        revenue: 185000,
        cost: 120000,
        profit: 65000,
      },
    ],
    topSellingProducts: [],
    leastSellingProducts: [],
    noMovementProducts: [],
    channelShare: [],
    topBrands: [],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        DashboardService,
      ],
    });

    service = TestBed.inject(DashboardService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe inicializarse con señales vacías y sin carga activa', () => {
    expect(service).toBeTruthy();
    expect(service.summary()).toBeNull();
    expect(service.metrics()).toBeNull();
    expect(service.isLoadingSummary()).toBeFalse();
    expect(service.isLoadingMetrics()).toBeFalse();
    expect(service.isExporting()).toBeFalse();
    expect(service.error()).toBeNull();
  });

  it('debe obtener el resumen en tiempo real vía GET /dashboard/summary y actualizar signal summary', () => {
    service.getSummary().subscribe((res) => {
      expect(res).toEqual(mockSummary);
    });

    expect(service.isLoadingSummary()).toBeTrue();

    const req = httpMock.expectOne(`${baseUrl}/summary`);
    expect(req.request.method).toBe('GET');
    req.flush(mockSummary);

    expect(service.summary()).toEqual(mockSummary);
    expect(service.isLoadingSummary()).toBeFalse();
    expect(service.error()).toBeNull();
  });

  it('debe capturar error al fallar getSummary()', () => {
    service.getSummary().subscribe({
      next: () => fail('debía fallar'),
      error: () => {
        expect(service.isLoadingSummary()).toBeFalse();
        expect(service.error()).toBe('Sin acceso al dashboard');
      },
    });

    const req = httpMock.expectOne(`${baseUrl}/summary`);
    req.flush({ message: 'Sin acceso al dashboard' }, { status: 403, statusText: 'Forbidden' });
  });

  it('debe consultar GET /dashboard/metrics sin filtros por defecto', () => {
    service.getMetrics().subscribe((res) => {
      expect(res).toEqual(mockMetrics);
    });

    expect(service.isLoadingMetrics()).toBeTrue();

    const req = httpMock.expectOne((r) => r.url === `${baseUrl}/metrics` && r.params.keys().length === 0);
    expect(req.request.method).toBe('GET');
    req.flush(mockMetrics);

    expect(service.metrics()).toEqual(mockMetrics);
    expect(service.isLoadingMetrics()).toBeFalse();
  });

  it('debe serializar filtros de fecha y arreglos de IDs en GET /dashboard/metrics', () => {
    service
      .getMetrics({
        dateFrom: ' 2026-11-01 ',
        dateTo: '2026-11-23',
        channelIds: ['ch-1', ' ch-2 '],
        categoryIds: ['cat-1'],
        brandIds: ['br-1', 'br-2'],
      })
      .subscribe();

    const req = httpMock.expectOne(
      (r) =>
        r.url === `${baseUrl}/metrics` &&
        r.params.get('dateFrom') === '2026-11-01' &&
        r.params.get('dateTo') === '2026-11-23' &&
        r.params.get('channelIds') === 'ch-1,ch-2' &&
        r.params.get('categoryIds') === 'cat-1' &&
        r.params.get('brandIds') === 'br-1,br-2'
    );
    expect(req.request.method).toBe('GET');
    req.flush(mockMetrics);
  });

  it('debe capturar errores en getMetrics() incluyendo arreglo de mensajes', () => {
    service.getMetrics().subscribe({
      next: () => fail('debía fallar'),
      error: () => {
        expect(service.isLoadingMetrics()).toBeFalse();
        expect(service.error()).toBe('dateFrom inválido · dateTo requerido');
      },
    });

    const req = httpMock.expectOne(`${baseUrl}/metrics`);
    req.flush(
      { message: ['dateFrom inválido', 'dateTo requerido'] },
      { status: 400, statusText: 'Bad Request' }
    );
  });

  it('debe exportar métricas en .xlsx y .pdf como blob parseando Content-Disposition', () => {
    const mockXlsx = new Blob(['xlsx-data'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    service
      .exportMetrics({ dateFrom: '2026-11-01', channelIds: ['ch-1'] }, 'xlsx')
      .subscribe((res) => {
        expect(res.blob).toEqual(mockXlsx);
        expect(res.filename).toBe('dashboard-noviembre.xlsx');
      });

    expect(service.isExporting()).toBeTrue();

    const req1 = httpMock.expectOne(
      (r) =>
        r.url === `${baseUrl}/metrics/export` &&
        r.method === 'GET' &&
        r.responseType === 'blob' &&
        r.params.get('format') === 'xlsx' &&
        r.params.get('dateFrom') === '2026-11-01' &&
        r.params.get('channelIds') === 'ch-1'
    );
    req1.flush(mockXlsx, {
      headers: {
        'content-disposition': 'attachment; filename="dashboard-noviembre.xlsx"',
      },
    });
    expect(service.isExporting()).toBeFalse();

    const mockPdf = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    service.exportMetrics({}, 'pdf').subscribe((res) => {
      expect(res.blob).toEqual(mockPdf);
      expect(res.filename).toMatch(/^dashboard-metricas-\d{4}-\d{2}-\d{2}\.pdf$/);
    });

    const req2 = httpMock.expectOne(
      (r) =>
        r.url === `${baseUrl}/metrics/export` &&
        r.responseType === 'blob' &&
        r.params.get('format') === 'pdf'
    );
    req2.flush(mockPdf, { headers: {} });
  });

  it('debe limpiar estado con clearState() y ser seguro para SSR en triggerFileDownload()', () => {
    service.getSummary().subscribe();
    httpMock.expectOne(`${baseUrl}/summary`).flush(mockSummary);
    expect(service.summary()).not.toBeNull();

    service.clearState();
    expect(service.summary()).toBeNull();
    expect(service.metrics()).toBeNull();
    expect(service.error()).toBeNull();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'server' },
        DashboardService,
      ],
    });
    const ssrService = TestBed.inject(DashboardService);
    expect(() =>
      ssrService.triggerFileDownload(new Blob(['pdf']), 'dashboard.pdf')
    ).not.toThrow();
  });
});
