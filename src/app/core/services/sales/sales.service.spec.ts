import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SalesService } from './sales.service';
import { environment } from '../../../../environments/environment';
import {
  CreateSaleRequest,
  Sale,
  SaleCustomerOption,
  SaleListResponse,
  SalePaymentMethodOption,
  SaleStatus,
} from '../../models/sale.models';
import { SalesChannel } from '../../models/sales-channel.models';

describe('SalesService', () => {
  let service: SalesService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/sales`;

  const mockStatuses: SaleStatus[] = [
    { id: 'st-1', code: 'registered', name: 'Registrada' },
    { id: 'st-2', code: 'voided', name: 'Anulada' },
  ];

  const mockChannels: SalesChannel[] = [
    { id: 'ch-1', name: 'Tienda Física', code: 'store', isActive: true },
    { id: 'ch-2', name: 'WhatsApp', code: 'whatsapp', isActive: true },
  ];

  const mockSale: Sale = {
    id: 'sale-1',
    saleNumber: 'VTA-20261121-0001',
    channelId: 'ch-2',
    channelName: 'WhatsApp',
    channelCode: 'whatsapp',
    warehouseId: 'wh-1',
    warehouseName: 'Bodega Central',
    customerId: null,
    sellerId: 'user-1',
    sellerName: 'Carlos Administrador',
    saleDate: '2026-11-21T18:00:00.000Z',
    subtotal: 2500,
    discount: 100,
    total: 2400,
    statusId: 'st-1',
    statusCode: 'registered',
    statusName: 'Registrada',
    observations: 'Entrega coordinada',
    itemsCount: 1,
    totalUnits: 2,
    cancellationReason: null,
    cancelledAt: null,
    cancelledBy: null,
    cancelledByName: null,
    items: [
      {
        id: 'si-1',
        productId: 'prod-1',
        productSku: 'IPH-16',
        productName: 'iPhone 16 Pro',
        lotId: 'lot-1',
        lotNumber: 'LOT-2026-001',
        quantity: 2,
        unitPrice: 1250,
        unitCost: 900,
        subtotal: 2500,
      },
    ],
    createdAt: '2026-11-21T18:00:00.000Z',
    updatedAt: '2026-11-21T18:00:00.000Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        SalesService,
      ],
    });

    service = TestBed.inject(SalesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe instanciarse correctamente', () => {
    expect(service).toBeTruthy();
  });

  describe('getChannels() & listStatuses()', () => {
    it('debe consultar GET /sales/channels con isActive opcional', () => {
      service.getChannels(true).subscribe((channels) => {
        expect(channels).toEqual(mockChannels);
      });

      const req = httpMock.expectOne(
        (r) => r.url === `${baseUrl}/channels` && r.params.get('isActive') === 'true'
      );
      expect(req.request.method).toBe('GET');
      req.flush(mockChannels);
    });

    it('debe soportar respuesta envuelta { items: [...] } en getChannels()', () => {
      service.getChannels().subscribe((channels) => {
        expect(channels).toEqual(mockChannels);
      });

      const req = httpMock.expectOne(`${baseUrl}/channels`);
      req.flush({ items: mockChannels });
    });

    it('debe consultar GET /sales/statuses', () => {
      service.listStatuses().subscribe((statuses) => {
        expect(statuses).toEqual(mockStatuses);
      });

      const req = httpMock.expectOne(`${baseUrl}/statuses`);
      expect(req.request.method).toBe('GET');
      req.flush(mockStatuses);
    });
  });

  describe('list() & getById()', () => {
    it('debe aplicar page=1 y limit=20 por defecto', () => {
      const mockResponse: SaleListResponse = {
        items: [mockSale],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      };

      service.list().subscribe((res) => {
        expect(res).toEqual(mockResponse);
      });

      const req = httpMock.expectOne(
        (r) =>
          r.url === baseUrl &&
          r.method === 'GET' &&
          r.params.get('page') === '1' &&
          r.params.get('limit') === '20'
      );
      req.flush(mockResponse);
    });

    it('debe serializar todos los filtros incluyendo channelId, warehouseId, productId, statusCode y fechas', () => {
      service
        .list({
          search: ' VTA-2026 ',
          channelId: 'ch-2',
          warehouseId: 'wh-1',
          productId: 'prod-1',
          sellerId: 'user-1',
          statusCode: 'registered',
          dateFrom: '2026-11-01',
          dateTo: '2026-11-30',
          page: 2,
          limit: 50,
        })
        .subscribe();

      const req = httpMock.expectOne(
        (r) =>
          r.url === baseUrl &&
          r.params.get('search') === 'VTA-2026' &&
          r.params.get('channelId') === 'ch-2' &&
          r.params.get('warehouseId') === 'wh-1' &&
          r.params.get('productId') === 'prod-1' &&
          r.params.get('sellerId') === 'user-1' &&
          r.params.get('statusCode') === 'registered' &&
          r.params.get('dateFrom') === '2026-11-01' &&
          r.params.get('dateTo') === '2026-11-30' &&
          r.params.get('page') === '2' &&
          r.params.get('limit') === '50'
      );
      req.flush({ items: [], total: 0, page: 2, limit: 50, totalPages: 0 });
    });

    it('debe obtener el detalle completo de una venta vía GET /sales/:id', () => {
      service.getById('sale-1').subscribe((sale) => {
        expect(sale.items?.length).toBe(1);
        expect(sale.items?.[0].lotNumber).toBe('LOT-2026-001');
      });

      const req = httpMock.expectOne(`${baseUrl}/sale-1`);
      expect(req.request.method).toBe('GET');
      req.flush(mockSale);
    });
  });

  describe('create(), update() & voidSale()', () => {
    it('debe crear venta con lotId opcional (FIFO o lote específico) vía POST /sales', () => {
      const payload: CreateSaleRequest = {
        channelId: 'ch-2',
        warehouseId: 'wh-1',
        discount: 100,
        observations: 'Entrega coordinada',
        items: [
          { productId: 'prod-1', quantity: 2, unitPrice: 1250, lotId: null },
          { productId: 'prod-2', quantity: 1, unitPrice: 500, lotId: 'lot-9' },
        ],
      };

      service.create(payload).subscribe((sale) => {
        expect(sale.saleNumber).toBe('VTA-20261121-0001');
      });

      const req = httpMock.expectOne(baseUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(payload);
      req.flush(mockSale);
    });

    it('debe editar solo datos no monetarios vía PATCH /sales/:id', () => {
      service
        .update('sale-1', { channelId: 'ch-1', observations: null })
        .subscribe((sale) => {
          expect(sale.channelId).toBe('ch-1');
        });

      const req = httpMock.expectOne(`${baseUrl}/sale-1`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ channelId: 'ch-1', observations: null });
      req.flush({ ...mockSale, channelId: 'ch-1', observations: null });
    });

    it('debe anular venta vía POST /sales/:id/void enviando cancellationReason', () => {
      service
        .voidSale('sale-1', { cancellationReason: 'Error en producto facturado' })
        .subscribe((sale) => {
          expect(sale.statusCode).toBe('voided');
          expect(sale.cancellationReason).toBe('Error en producto facturado');
        });

      const req = httpMock.expectOne(`${baseUrl}/sale-1/void`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        cancellationReason: 'Error en producto facturado',
      });
      req.flush({
        ...mockSale,
        statusCode: 'voided',
        statusName: 'Anulada',
        cancellationReason: 'Error en producto facturado',
      });
    });
  });

  describe('exportSales() & SSR safety', () => {
    it('debe exportar Excel sin page/limit y parsear Content-Disposition', () => {
      const mockBlob = new Blob(['xlsx'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });

      service
        .exportSales({ channelId: 'ch-2', page: 3, limit: 20 }, 'xlsx')
        .subscribe((res) => {
          expect(res.blob).toEqual(mockBlob);
          expect(res.filename).toBe('ventas-noviembre.xlsx');
        });

      const req = httpMock.expectOne(
        (r) =>
          r.url === `${baseUrl}/export` &&
          r.responseType === 'blob' &&
          r.params.get('format') === 'xlsx' &&
          r.params.get('channelId') === 'ch-2' &&
          !r.params.has('page') &&
          !r.params.has('limit')
      );

      req.flush(mockBlob, {
        headers: {
          'content-disposition': 'attachment; filename="ventas-noviembre.xlsx"',
        },
      });
    });

    it('debe decodificar filename*=UTF-8 para CSV y usar fallback si falta header', () => {
      const mockBlob = new Blob(['folio,total\n'], { type: 'text/csv' });

      service.exportSales({}, 'csv').subscribe((res) => {
        expect(res.filename).toBe('ventas catálogo 2026.csv');
      });

      const req1 = httpMock.expectOne(`${baseUrl}/export?format=csv`);
      req1.flush(mockBlob, {
        headers: {
          'content-disposition':
            "attachment; filename*=UTF-8''ventas%20cat%C3%A1logo%202026.csv",
        },
      });

      service.exportSales({}, 'xlsx').subscribe((res) => {
        expect(res.filename).toMatch(/^ventas-\d{4}-\d{2}-\d{2}\.xlsx$/);
      });

      const req2 = httpMock.expectOne(`${baseUrl}/export?format=xlsx`);
      req2.flush(mockBlob, { headers: {} });
    });

    it('triggerFileDownload() no debe fallar en entorno SSR (server)', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: PLATFORM_ID, useValue: 'server' },
          SalesService,
        ],
      });

      const ssrService = TestBed.inject(SalesService);
      expect(() =>
        ssrService.triggerFileDownload(new Blob(['test']), 'ventas.xlsx')
      ).not.toThrow();
    });
  });

  describe('Fase 7: getActiveCustomers(), getActivePaymentMethods() & downloadQuotePdf()', () => {
    it('debe consultar GET /sales/customers con search y limit', () => {
      const mockCustomers: SaleCustomerOption[] = [
        {
          id: 'cust-1',
          fullName: 'María Fernández',
          entityTypeName: 'natural',
          documentTypeCode: 'DNI',
          documentNumber: '0801-1995-12345',
          email: 'maria@example.com',
          phone: '+504 9999-1111',
        },
      ];

      service.getActiveCustomers(' María ', 25).subscribe((res) => {
        expect(res).toEqual(mockCustomers);
      });

      const req = httpMock.expectOne(
        (r) =>
          r.url === `${baseUrl}/customers` &&
          r.method === 'GET' &&
          r.params.get('search') === 'María' &&
          r.params.get('limit') === '25'
      );
      req.flush(mockCustomers);
    });

    it('debe consultar GET /sales/payment-methods', () => {
      const mockMethods: SalePaymentMethodOption[] = [
        { id: 'pm-1', name: 'Transferencia bancaria', instructions: 'BAC #123' },
      ];

      service.getActivePaymentMethods().subscribe((res) => {
        expect(res).toEqual(mockMethods);
      });

      const req = httpMock.expectOne(`${baseUrl}/payment-methods`);
      expect(req.request.method).toBe('GET');
      req.flush(mockMethods);
    });

    it('debe descargar PDF de cotización vía GET /sales/quotes/:id/pdf como blob', () => {
      const mockPdf = new Blob(['%PDF-1.4'], { type: 'application/pdf' });

      service.downloadQuotePdf('ord-123').subscribe((res) => {
        expect(res.blob).toEqual(mockPdf);
        expect(res.filename).toBe('COT-20261122-0001.pdf');
      });

      const req = httpMock.expectOne(`${baseUrl}/quotes/ord-123/pdf`);
      expect(req.request.method).toBe('GET');
      expect(req.request.responseType).toBe('blob');
      req.flush(mockPdf, {
        headers: {
          'content-disposition': 'attachment; filename="COT-20261122-0001.pdf"',
        },
      });
    });
  });
});
