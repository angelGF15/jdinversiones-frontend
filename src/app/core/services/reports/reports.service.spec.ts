import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ReportsService } from './reports.service';
import { environment } from '../../../../environments/environment';
import {
  ChannelsReportResponse,
  InventoryReportResponse,
  ProductsReportResponse,
  SalesReportResponse,
} from '../../models/report.models';

describe('ReportsService', () => {
  let service: ReportsService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/reports`;

  const mockInventory: InventoryReportResponse = {
    generatedAt: '2026-11-23T12:00:00.000Z',
    thresholds: { lowStockThreshold: 5, noMovementThresholdDays: 30 },
    summary: {
      totalProducts: 1,
      totalUnitsAvailable: 3,
      totalUnitsReserved: 0,
      totalCostValue: 1500,
      totalCommercialValue: 2400,
      inStockCount: 0,
      lowStockCount: 1,
      outOfStockCount: 0,
      lowStockThreshold: 5,
    },
    items: [
      {
        productId: 'prod-1',
        sku: 'SKU-001',
        productName: 'Producto Demo',
        categoryId: 'cat-1',
        categoryName: 'Accesorios',
        brandId: 'br-1',
        brandName: 'Belkin',
        salePrice: 800,
        avgUnitCost: 500,
        unitsAvailable: 3,
        unitsReserved: 0,
        costValue: 1500,
        commercialValue: 2400,
        stockStatus: 'low_stock',
        warehousesCount: 1,
      },
    ],
  };

  const mockSales: SalesReportResponse = {
    period: { dateFrom: '2026-11-01', dateTo: '2026-11-23' },
    groupBy: 'day',
    summary: {
      salesCount: 10,
      unitsSold: 15,
      subtotal: 12000,
      discount: 500,
      revenueTotal: 11500,
      costTotal: 7000,
      grossProfit: 4500,
      avgTicket: 1150,
      prevSalesCount: 8,
      prevRevenueTotal: 10000,
      revenueGrowthPct: 15,
      salesCountGrowthPct: 25,
    },
    series: [],
    byChannel: [],
    byCategory: [],
    byProduct: [],
    quotes: {
      quotesCount: 2,
      quotesTotalAmount: 4200,
      items: [],
    },
  };

  const mockProducts: ProductsReportResponse = {
    period: { dateFrom: '2026-11-01', dateTo: '2026-11-23' },
    thresholds: { lowStockThreshold: 5, noMovementThresholdDays: 30 },
    appliedNoMovementDays: 45,
    sortBy: 'units',
    summary: {
      totalProductsEvaluated: 5,
      totalUnitsSold: 25,
      totalRevenue: 20000,
      totalCost: 13000,
      totalProfit: 7000,
      noMovementCount: 1,
    },
    topSelling: [],
    leastSelling: [],
    noMovement: [],
  };

  const mockChannels: ChannelsReportResponse = {
    period: { dateFrom: '2026-11-01', dateTo: '2026-11-23' },
    summary: {
      totalChannels: 2,
      activeChannelsWithSales: 2,
      totalSalesCount: 10,
      totalUnitsSold: 15,
      totalRevenue: 11500,
      prevTotalRevenue: 10000,
      growthPct: 15,
    },
    items: [],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        ReportsService,
      ],
    });

    service = TestBed.inject(ReportsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe inicializarse con señales de estado en reposo', () => {
    expect(service).toBeTruthy();
    expect(service.isLoading()).toBeFalse();
    expect(service.isExporting()).toBeFalse();
    expect(service.error()).toBeNull();
  });

  describe('Inventario (/reports/inventory)', () => {
    it('debe consultar GET /reports/inventory con todos los filtros incluyendo minStock=0', () => {
      service
        .getInventoryReport({
          categoryId: 'cat-1',
          brandId: 'br-1',
          stockStatus: 'low_stock',
          minStock: 0,
          maxStock: 5,
          search: ' SKU-001 ',
        })
        .subscribe((res) => {
          expect(res).toEqual(mockInventory);
        });

      expect(service.isLoading()).toBeTrue();

      const req = httpMock.expectOne(
        (r) =>
          r.url === `${baseUrl}/inventory` &&
          r.method === 'GET' &&
          r.params.get('categoryId') === 'cat-1' &&
          r.params.get('brandId') === 'br-1' &&
          r.params.get('stockStatus') === 'low_stock' &&
          r.params.get('minStock') === '0' &&
          r.params.get('maxStock') === '5' &&
          r.params.get('search') === 'SKU-001'
      );
      req.flush(mockInventory);

      expect(service.isLoading()).toBeFalse();
      expect(service.error()).toBeNull();
    });

    it('debe exportar inventario como blob (.xlsx y .pdf)', () => {
      const mockBlob = new Blob(['xlsx'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });

      service.exportInventoryReport({ stockStatus: 'out_of_stock' }, 'xlsx').subscribe((res) => {
        expect(res.blob).toEqual(mockBlob);
        expect(res.filename).toBe('inventario-agotados.xlsx');
      });

      const req = httpMock.expectOne(
        (r) =>
          r.url === `${baseUrl}/inventory/export` &&
          r.responseType === 'blob' &&
          r.params.get('format') === 'xlsx' &&
          r.params.get('stockStatus') === 'out_of_stock'
      );
      req.flush(mockBlob, {
        headers: { 'content-disposition': 'attachment; filename="inventario-agotados.xlsx"' },
      });
    });
  });

  describe('Ventas y Cotizaciones (/reports/sales)', () => {
    it('debe consultar GET /reports/sales con filtros de fecha, groupBy, channelIds, categoría y producto', () => {
      service
        .getSalesReport({
          dateFrom: '2026-11-01',
          dateTo: '2026-11-23',
          groupBy: 'week',
          channelIds: ['ch-1', 'ch-2'],
          categoryId: 'cat-1',
          productId: 'prod-1',
        })
        .subscribe((res) => {
          expect(res.quotes.quotesCount).toBe(2);
          expect(res).toEqual(mockSales);
        });

      const req = httpMock.expectOne(
        (r) =>
          r.url === `${baseUrl}/sales` &&
          r.method === 'GET' &&
          r.params.get('dateFrom') === '2026-11-01' &&
          r.params.get('dateTo') === '2026-11-23' &&
          r.params.get('groupBy') === 'week' &&
          r.params.get('channelIds') === 'ch-1,ch-2' &&
          r.params.get('categoryId') === 'cat-1' &&
          r.params.get('productId') === 'prod-1'
      );
      req.flush(mockSales);
    });

    it('debe exportar ventas a PDF decodificando filename*=UTF-8', () => {
      const mockPdf = new Blob(['%PDF-1.4'], { type: 'application/pdf' });

      service.exportSalesReport({ groupBy: 'month' }, 'pdf').subscribe((res) => {
        expect(res.blob).toEqual(mockPdf);
        expect(res.filename).toBe('ventas noviembre 2026.pdf');
      });

      const req = httpMock.expectOne(
        (r) =>
          r.url === `${baseUrl}/sales/export` &&
          r.responseType === 'blob' &&
          r.params.get('format') === 'pdf' &&
          r.params.get('groupBy') === 'month'
      );
      req.flush(mockPdf, {
        headers: {
          'content-disposition': "attachment; filename*=UTF-8''ventas%20noviembre%202026.pdf",
        },
      });
    });
  });

  describe('Productos (/reports/products)', () => {
    it('debe consultar GET /reports/products con sortBy y noMovementDays', () => {
      service
        .getProductsReport({
          dateFrom: '2026-11-01',
          dateTo: '2026-11-23',
          categoryId: 'cat-1',
          brandId: 'br-1',
          sortBy: 'units',
          noMovementDays: 45,
        })
        .subscribe((res) => {
          expect(res).toEqual(mockProducts);
        });

      const req = httpMock.expectOne(
        (r) =>
          r.url === `${baseUrl}/products` &&
          r.method === 'GET' &&
          r.params.get('sortBy') === 'units' &&
          r.params.get('noMovementDays') === '45' &&
          r.params.get('categoryId') === 'cat-1' &&
          r.params.get('brandId') === 'br-1'
      );
      req.flush(mockProducts);
    });

    it('debe exportar productos a Excel con fallback de nombre si falta header', () => {
      const mockBlob = new Blob(['xlsx']);

      service.exportProductsReport({ sortBy: 'revenue' }, 'xlsx').subscribe((res) => {
        expect(res.filename).toMatch(/^reporte-productos-\d{4}-\d{2}-\d{2}\.xlsx$/);
      });

      const req = httpMock.expectOne(
        (r) =>
          r.url === `${baseUrl}/products/export` &&
          r.responseType === 'blob' &&
          r.params.get('format') === 'xlsx' &&
          r.params.get('sortBy') === 'revenue'
      );
      req.flush(mockBlob, { headers: {} });
    });
  });

  describe('Canales (/reports/channels)', () => {
    it('debe consultar GET /reports/channels y exportar en PDF', () => {
      service.getChannelsReport({ dateFrom: '2026-11-01', dateTo: '2026-11-23' }).subscribe((res) => {
        expect(res).toEqual(mockChannels);
      });

      const req1 = httpMock.expectOne(
        (r) =>
          r.url === `${baseUrl}/channels` &&
          r.params.get('dateFrom') === '2026-11-01' &&
          r.params.get('dateTo') === '2026-11-23'
      );
      req1.flush(mockChannels);

      const mockPdf = new Blob(['%PDF']);
      service.exportChannelsReport({ dateFrom: '2026-11-01' }, 'pdf').subscribe((res) => {
        expect(res.blob).toEqual(mockPdf);
        expect(res.filename).toBe('canales.pdf');
      });

      const req2 = httpMock.expectOne(
        (r) =>
          r.url === `${baseUrl}/channels/export` &&
          r.responseType === 'blob' &&
          r.params.get('format') === 'pdf' &&
          r.params.get('dateFrom') === '2026-11-01'
      );
      req2.flush(mockPdf, {
        headers: { 'content-disposition': 'attachment; filename="canales.pdf"' },
      });
    });
  });

  describe('Manejo de errores y SSR safety', () => {
    it('debe actualizar signal error e isLoading/isExporting cuando fallan las peticiones', () => {
      service.getInventoryReport().subscribe({
        next: () => fail('debía fallar'),
        error: () => {
          expect(service.isLoading()).toBeFalse();
          expect(service.error()).toBe('Error en BD');
        },
      });
      httpMock
        .expectOne(`${baseUrl}/inventory`)
        .flush({ message: 'Error en BD' }, { status: 500, statusText: 'Server Error' });

      service.exportSalesReport({}, 'pdf').subscribe({
        next: () => fail('debía fallar'),
        error: () => {
          expect(service.isExporting()).toBeFalse();
          expect(service.error()).toContain('403');
        },
      });
      httpMock
        .expectOne(`${baseUrl}/sales/export?format=pdf`)
        .flush(new Blob(['forbidden']), { status: 403, statusText: 'Sin permiso REPORT_EXPORT' });
    });

    it('triggerFileDownload() no debe fallar en entorno SSR (server)', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: PLATFORM_ID, useValue: 'server' },
          ReportsService,
        ],
      });
      const ssrService = TestBed.inject(ReportsService);
      expect(() =>
        ssrService.triggerFileDownload(new Blob(['xlsx']), 'reporte.xlsx')
      ).not.toThrow();
    });
  });
});
