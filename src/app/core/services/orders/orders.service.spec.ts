import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OrdersService } from './orders.service';
import { environment } from '../../../../environments/environment';
import {
  CheckoutTypeOption,
  CreateQuoteRequest,
  OrderDetail,
  OrderListResponse,
  OrderNotificationItem,
  OrderPaymentMethodOption,
  OrderStatusOption,
  RetryOrderNotificationResponse,
} from '../../models/order.models';

describe('OrdersService', () => {
  let service: OrdersService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/orders`;

  const mockStatuses: OrderStatusOption[] = [
    { id: 'st-1', code: 'pending', name: 'Pendiente' },
    { id: 'st-2', code: 'confirmed', name: 'Confirmada' },
    { id: 'st-3', code: 'delivered', name: 'Entregada' },
    { id: 'st-4', code: 'cancelled', name: 'Cancelada' },
    { id: 'st-5', code: 'quote', name: 'Cotización' },
  ];

  const mockCheckoutTypes: CheckoutTypeOption[] = [
    { id: 'ct-1', code: 'public', name: 'Tienda Pública', description: null, isActive: true },
    { id: 'ct-2', code: 'admin', name: 'Panel Administrativo', description: null, isActive: true },
  ];

  const mockPaymentMethods: OrderPaymentMethodOption[] = [
    { id: 'pm-1', name: 'Transferencia bancaria', instructions: 'BAC #123', isActive: true },
    { id: 'pm-2', name: 'Efectivo', instructions: null, isActive: true },
  ];

  const mockNotification: OrderNotificationItem = {
    id: 'notif-1',
    orderId: 'ord-1',
    channelId: 'ch-email',
    channelCode: 'email',
    channelName: 'Correo electrónico',
    recipientTypeId: 'rt-1',
    recipientTypeCode: 'admin',
    recipientTypeName: 'Administrador',
    recipientContact: 'ventas@jdinversiones.hn',
    statusId: 'ns-failed',
    statusCode: 'failed',
    statusName: 'Fallida',
    sentAt: null,
    createdAt: '2026-11-22T18:00:00.000Z',
  };

  const mockOrderDetail: OrderDetail = {
    id: 'ord-1',
    orderNumber: 'ORD-20261122-0001',
    customerId: 'cust-1',
    customerName: 'María López',
    isGuest: false,
    customerEmail: 'maria@example.com',
    customerPhone: '+504 9999-1111',
    paymentMethodId: 'pm-1',
    paymentMethodName: 'Transferencia bancaria',
    checkoutTypeId: 'ct-1',
    checkoutTypeCode: 'public',
    checkoutTypeName: 'Tienda Pública',
    statusId: 'st-1',
    statusCode: 'pending',
    statusName: 'Pendiente',
    currency: 'HNL',
    subtotal: 28990,
    shippingCost: 150,
    discount: 0,
    total: 29140,
    itemsCount: 1,
    totalUnits: 1,
    failedNotificationsCount: 1,
    validUntil: null,
    createdAt: '2026-11-22T18:00:00.000Z',
    updatedAt: '2026-11-22T18:00:00.000Z',
    cartId: null,
    customerDocumentTypeCode: 'DNI',
    customerDocumentNumber: '0801-1990-12345',
    customerStatusCode: 'active',
    paymentMethodInstructions: 'BAC #123',
    notes: 'Llamar antes de entregar',
    internalNotes: 'Validar comprobante',
    cancellationReason: null,
    statusUpdatedAt: null,
    statusUpdatedBy: null,
    statusUpdatedByName: null,
    items: [
      {
        id: 'oi-1',
        productId: 'prod-1',
        productSku: 'APL-IP15',
        productName: 'iPhone 15 Pro',
        productSlug: 'iphone-15-pro',
        brandName: 'Apple',
        primaryImageUrl: null,
        quantity: 1,
        unitPrice: 28990,
        subtotal: 28990,
        stockAvailable: 5,
        hasStockIssue: false,
      },
    ],
    shippingAddress: null,
    billingAddress: null,
    notifications: [mockNotification],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        OrdersService,
      ],
    });

    service = TestBed.inject(OrdersService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe instanciarse correctamente', () => {
    expect(service).toBeTruthy();
  });

  describe('Catálogos de soporte', () => {
    it('debe consultar GET /orders/statuses', () => {
      service.getStatuses().subscribe((res) => {
        expect(res).toEqual(mockStatuses);
      });

      const req = httpMock.expectOne(`${baseUrl}/statuses`);
      expect(req.request.method).toBe('GET');
      req.flush(mockStatuses);
    });

    it('debe consultar GET /orders/checkout-types', () => {
      service.getCheckoutTypes().subscribe((res) => {
        expect(res).toEqual(mockCheckoutTypes);
      });

      const req = httpMock.expectOne(`${baseUrl}/checkout-types`);
      expect(req.request.method).toBe('GET');
      req.flush(mockCheckoutTypes);
    });

    it('debe consultar GET /orders/payment-methods', () => {
      service.getPaymentMethods().subscribe((res) => {
        expect(res).toEqual(mockPaymentMethods);
      });

      const req = httpMock.expectOne(`${baseUrl}/payment-methods`);
      expect(req.request.method).toBe('GET');
      req.flush(mockPaymentMethods);
    });
  });

  describe('list() & getById()', () => {
    it('debe aplicar paginación por defecto y serializar todos los filtros', () => {
      const mockResponse: OrderListResponse = {
        items: [mockOrderDetail],
        total: 1,
        page: 2,
        limit: 50,
        totalPages: 1,
      };

      service
        .list({
          search: ' ORD-2026 ',
          statusCode: 'pending',
          paymentMethodId: 'pm-1',
          checkoutTypeCode: 'public',
          customerId: 'cust-1',
          dateFrom: '2026-11-01',
          dateTo: '2026-11-30',
          page: 2,
          limit: 50,
        })
        .subscribe((res) => {
          expect(res).toEqual(mockResponse);
        });

      const req = httpMock.expectOne(
        (r) =>
          r.url === baseUrl &&
          r.method === 'GET' &&
          r.params.get('search') === 'ORD-2026' &&
          r.params.get('statusCode') === 'pending' &&
          r.params.get('paymentMethodId') === 'pm-1' &&
          r.params.get('checkoutTypeCode') === 'public' &&
          r.params.get('customerId') === 'cust-1' &&
          r.params.get('dateFrom') === '2026-11-01' &&
          r.params.get('dateTo') === '2026-11-30' &&
          r.params.get('page') === '2' &&
          r.params.get('limit') === '50'
      );
      req.flush(mockResponse);
    });

    it('debe obtener el detalle completo mediante GET /orders/:id', () => {
      service.getById('ord-1').subscribe((res) => {
        expect(res.orderNumber).toBe('ORD-20261122-0001');
        expect(res.items.length).toBe(1);
      });

      const req = httpMock.expectOne(`${baseUrl}/ord-1`);
      expect(req.request.method).toBe('GET');
      req.flush(mockOrderDetail);
    });
  });

  describe('updateStatus() & updateInternalNotes()', () => {
    it('debe actualizar el estado vía PATCH /orders/:id/status', () => {
      service
        .updateStatus('ord-1', { statusCode: 'cancelled', cancellationReason: 'Pago no confirmado' })
        .subscribe((res) => {
          expect(res.statusCode).toBe('cancelled');
        });

      const req = httpMock.expectOne(`${baseUrl}/ord-1/status`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({
        statusCode: 'cancelled',
        cancellationReason: 'Pago no confirmado',
      });
      req.flush({
        ...mockOrderDetail,
        statusCode: 'cancelled',
        cancellationReason: 'Pago no confirmado',
      });
    });

    it('debe guardar observaciones internas vía PATCH /orders/:id/internal-notes', () => {
      service.updateInternalNotes('ord-1', 'Confirmado con gerencia').subscribe((res) => {
        expect(res.internalNotes).toBe('Confirmado con gerencia');
      });

      const req = httpMock.expectOne(`${baseUrl}/ord-1/internal-notes`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ internalNotes: 'Confirmado con gerencia' });
      req.flush({ ...mockOrderDetail, internalNotes: 'Confirmado con gerencia' });
    });
  });

  describe('listNotifications() & retryNotification()', () => {
    it('debe listar notificaciones mediante GET /orders/:id/notifications', () => {
      service.listNotifications('ord-1').subscribe((res) => {
        expect(res).toEqual([mockNotification]);
      });

      const req = httpMock.expectOne(`${baseUrl}/ord-1/notifications`);
      expect(req.request.method).toBe('GET');
      req.flush([mockNotification]);
    });

    it('debe reintentar notificación fallida mediante POST /orders/:id/notifications/:nid/retry', () => {
      const retryResponse: RetryOrderNotificationResponse = {
        sent: true,
        message: 'Reenviado exitosamente',
        notification: { ...mockNotification, statusCode: 'sent', statusName: 'Enviada' },
      };

      service.retryNotification('ord-1', 'notif-1').subscribe((res) => {
        expect(res.sent).toBeTrue();
        expect(res.notification.statusCode).toBe('sent');
      });

      const req = httpMock.expectOne(`${baseUrl}/ord-1/notifications/notif-1/retry`);
      expect(req.request.method).toBe('POST');
      req.flush(retryResponse);
    });
  });

  describe('createQuote(), downloadQuotePdf() & SSR safety', () => {
    it('debe crear cotización vía POST /orders/quotes', () => {
      const payload: CreateQuoteRequest = {
        customerId: 'cust-1',
        paymentMethodId: 'pm-1',
        discount: 500,
        notes: 'Válida por 7 días',
        validUntil: '2026-11-29',
        items: [{ productId: 'prod-1', quantity: 2, unitPrice: 28990 }],
      };

      service.createQuote(payload).subscribe((res) => {
        expect(res.orderNumber).toBe('COT-20261122-0001');
      });

      const req = httpMock.expectOne(`${baseUrl}/quotes`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(payload);
      req.flush({
        ...mockOrderDetail,
        orderNumber: 'COT-20261122-0001',
        statusCode: 'quote',
        statusName: 'Cotización',
      });
    });

    it('debe descargar PDF como blob y parsear Content-Disposition', () => {
      const mockPdf = new Blob(['%PDF-1.4'], { type: 'application/pdf' });

      service.downloadQuotePdf('ord-1').subscribe((res) => {
        expect(res.blob).toEqual(mockPdf);
        expect(res.filename).toBe('COT-20261122-0001.pdf');
      });

      const req = httpMock.expectOne(`${baseUrl}/ord-1/quote-pdf`);
      expect(req.request.method).toBe('GET');
      expect(req.request.responseType).toBe('blob');
      req.flush(mockPdf, {
        headers: {
          'content-disposition': 'attachment; filename="COT-20261122-0001.pdf"',
        },
      });
    });

    it('triggerFileDownload() no debe fallar en entorno SSR (server)', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: PLATFORM_ID, useValue: 'server' },
          OrdersService,
        ],
      });

      const ssrService = TestBed.inject(OrdersService);
      expect(() =>
        ssrService.triggerFileDownload(new Blob(['pdf']), 'cotizacion.pdf')
      ).not.toThrow();
    });
  });
});
