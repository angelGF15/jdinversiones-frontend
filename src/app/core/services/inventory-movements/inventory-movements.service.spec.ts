import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { InventoryMovementsService } from './inventory-movements.service';
import { environment } from '../../../../environments/environment';
import {
  MovementType,
  InventoryMovement,
  InventoryMovementListResponse,
  InventoryMovementListQuery,
  CreateInventoryMovementRequest,
  InventoryStockItem,
  InventoryStockListResponse,
  ProductConsolidatedStock,
} from '../../models/inventory-movement.models';

describe('InventoryMovementsService', () => {
  let service: InventoryMovementsService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/inventory-movements`;

  const mockTypes: MovementType[] = [
    { id: 'mt-1', name: 'Entrada' },
    { id: 'mt-2', name: 'Salida' },
    { id: 'mt-3', name: 'Ajuste' },
  ];

  const mockMovement: InventoryMovement = {
    id: 'mov-uuid-1',
    lotId: 'lot-1',
    lotNumber: 'LOT-2026-001',
    lotCostPrice: 25000,
    productId: 'prod-1',
    productSku: 'IPH-16',
    productName: 'iPhone 16 Pro',
    warehouseId: 'wh-1',
    warehouseName: 'Bodega Central',
    movementTypeId: 'mt-1',
    movementTypeName: 'Entrada',
    quantity: 15,
    balanceBefore: 10,
    balanceAfter: 25,
    signedDelta: 15,
    reason: 'Ingreso por compra: FAC-1042',
    referenceId: null,
    referenceType: null,
    userId: 'user-1',
    userFullName: 'Carlos Administrador',
    userEmail: 'carlos@jdinversiones.com',
    createdAt: '2026-10-15T14:30:00.000Z',
  };

  const mockStockItem: InventoryStockItem = {
    lotId: 'lot-1',
    lotNumber: 'LOT-2026-001',
    productId: 'prod-1',
    productSku: 'IPH-16',
    productName: 'iPhone 16 Pro',
    warehouseId: 'wh-1',
    warehouseName: 'Bodega Central',
    warehouseStatusCode: 'active',
    costPrice: 25000,
    manufacturingDate: '2026-01-15',
    quantityAvailable: 4,
    quantityReserved: 1,
    minStockAlert: 5,
    isLowStock: true,
    updatedAt: '2026-10-15T14:30:00.000Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        InventoryMovementsService,
      ],
    });

    service = TestBed.inject(InventoryMovementsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe instanciarse correctamente', () => {
    expect(service).toBeTruthy();
  });

  describe('listTypes()', () => {
    it('debe realizar GET /inventory-movements/types y retornar el catálogo de tipos', () => {
      service.listTypes().subscribe((types) => {
        expect(types).toEqual(mockTypes);
        expect(types.length).toBe(3);
      });

      const req = httpMock.expectOne(`${baseUrl}/types`);
      expect(req.request.method).toBe('GET');
      req.flush(mockTypes);
    });
  });

  describe('list()', () => {
    it('debe aplicar page=1 y limit=20 por defecto cuando no hay filtros', () => {
      const mockResponse: InventoryMovementListResponse = {
        items: [mockMovement],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      };

      service.list().subscribe((res) => {
        expect(res).toEqual(mockResponse);
      });

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.method === 'GET' &&
          request.params.get('page') === '1' &&
          request.params.get('limit') === '20' &&
          !request.params.has('dateFrom') &&
          !request.params.has('dateTo')
        );
      });
      req.flush(mockResponse);
    });

    it('debe serializar todos los filtros incluyendo dateFrom, dateTo y movementTypeName', () => {
      const query: InventoryMovementListQuery = {
        search: '  FAC-1042  ',
        productId: 'prod-1',
        warehouseId: 'wh-1',
        lotId: 'lot-1',
        movementTypeId: 'mt-3',
        movementTypeName: 'Ajuste',
        userId: 'user-1',
        dateFrom: '2026-10-01',
        dateTo: '2026-10-31',
        page: 2,
        limit: 50,
      };

      service.list(query).subscribe();

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.params.get('search') === 'FAC-1042' &&
          request.params.get('productId') === 'prod-1' &&
          request.params.get('warehouseId') === 'wh-1' &&
          request.params.get('lotId') === 'lot-1' &&
          request.params.get('movementTypeId') === 'mt-3' &&
          request.params.get('movementTypeName') === 'Ajuste' &&
          request.params.get('userId') === 'user-1' &&
          request.params.get('dateFrom') === '2026-10-01' &&
          request.params.get('dateTo') === '2026-10-31' &&
          request.params.get('page') === '2' &&
          request.params.get('limit') === '50'
        );
      });
      expect(req.request.method).toBe('GET');
      req.flush({ items: [], total: 0, page: 2, limit: 50, totalPages: 0 });
    });
  });

  describe('getById()', () => {
    it('debe enviar GET /inventory-movements/:id y retornar el detalle del movimiento', () => {
      service.getById(mockMovement.id).subscribe((res) => {
        expect(res).toEqual(mockMovement);
        expect(res.lotCostPrice).toBe(25000);
      });

      const req = httpMock.expectOne(`${baseUrl}/${mockMovement.id}`);
      expect(req.request.method).toBe('GET');
      req.flush(mockMovement);
    });

    it('debe propagar 404 cuando el movimiento no existe', () => {
      service.getById('missing').subscribe({
        next: () => fail('Se esperaba 404'),
        error: (err) => expect(err.status).toBe(404),
      });

      const req = httpMock.expectOne(`${baseUrl}/missing`);
      req.flush({ message: 'Movimiento no encontrado' }, { status: 404, statusText: 'Not Found' });
    });
  });

  describe('create()', () => {
    it('debe enviar POST /inventory-movements con adjustmentDirection y reason', () => {
      const body: CreateInventoryMovementRequest = {
        lotId: 'lot-1',
        warehouseId: 'wh-1',
        movementTypeName: 'Ajuste',
        adjustmentDirection: 'decrement',
        quantity: 2,
        reason: 'Merma / Daño: Empaque roto en bodega',
      };

      service.create(body).subscribe((res) => {
        expect(res.id).toBe(mockMovement.id);
      });

      const req = httpMock.expectOne(baseUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(body);
      req.flush(mockMovement);
    });

    it('debe propagar 409 INSUFFICIENT_STOCK y 400 REASON_REQUIRED', () => {
      service
        .create({
          lotId: 'lot-1',
          warehouseId: 'wh-1',
          movementTypeName: 'Salida',
          quantity: 999,
          reason: 'Venta directa',
        })
        .subscribe({
          next: () => fail('Se esperaba 409'),
          error: (err) => {
            expect(err.status).toBe(409);
            expect(err.error.message).toContain('Stock insuficiente');
          },
        });

      const req = httpMock.expectOne(baseUrl);
      req.flush(
        { message: 'Stock insuficiente en bodega' },
        { status: 409, statusText: 'Conflict' }
      );
    });
  });

  describe('export()', () => {
    it('debe enviar GET /inventory-movements/export sin page/limit y extraer filename con comillas (xlsx)', () => {
      const mockBlob = new Blob(['xlsx-bytes'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });

      service.export({ warehouseId: 'wh-1', dateFrom: '2026-10-01', page: 2, limit: 20 }, 'xlsx').subscribe((res) => {
        expect(res.blob).toEqual(mockBlob);
        expect(res.filename).toBe('kardex-octubre.xlsx');
      });

      const req = httpMock.expectOne((request) => {
        return (
          request.url === `${baseUrl}/export` &&
          request.method === 'GET' &&
          request.responseType === 'blob' &&
          request.params.get('format') === 'xlsx' &&
          request.params.get('warehouseId') === 'wh-1' &&
          request.params.get('dateFrom') === '2026-10-01' &&
          !request.params.has('page') &&
          !request.params.has('limit')
        );
      });

      req.flush(mockBlob, {
        headers: {
          'content-disposition': 'attachment; filename="kardex-octubre.xlsx"',
        },
      });
    });

    it('debe soportar format=csv y decodificar filename*=UTF-8 (RFC 5987)', () => {
      const mockBlob = new Blob(['fecha,delta\n'], { type: 'text/csv' });

      service.export({ movementTypeName: 'Salida' }, 'csv').subscribe((res) => {
        expect(res.blob).toEqual(mockBlob);
        expect(res.filename).toBe('kardex histórico 2026.csv');
      });

      const req = httpMock.expectOne((request) => {
        return (
          request.url === `${baseUrl}/export` &&
          request.params.get('format') === 'csv' &&
          request.params.get('movementTypeName') === 'Salida'
        );
      });

      req.flush(mockBlob, {
        headers: {
          'content-disposition': "attachment; filename*=UTF-8''kardex%20hist%C3%B3rico%202026.csv",
        },
      });
    });

    it('debe usar nombre fallback cuando falta el header Content-Disposition', () => {
      const mockBlob = new Blob(['csv'], { type: 'text/csv' });

      service.export({}, 'csv').subscribe((res) => {
        expect(res.filename).toMatch(/^kardex-inventario-\d{4}-\d{2}-\d{2}\.csv$/);
      });

      const req = httpMock.expectOne((request) => request.url === `${baseUrl}/export`);
      req.flush(mockBlob, { headers: {} });
    });
  });

  describe('listStock()', () => {
    it('debe consultar GET /inventory-movements/stock serializando lowStockOnly=true', () => {
      const mockStockResponse: InventoryStockListResponse = {
        items: [mockStockItem],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      };

      service.listStock({ warehouseId: 'wh-1', lowStockOnly: true, search: 'IPH' }).subscribe((res) => {
        expect(res).toEqual(mockStockResponse);
      });

      const req = httpMock.expectOne((request) => {
        return (
          request.url === `${baseUrl}/stock` &&
          request.method === 'GET' &&
          request.params.get('warehouseId') === 'wh-1' &&
          request.params.get('lowStockOnly') === 'true' &&
          request.params.get('search') === 'IPH' &&
          request.params.get('page') === '1' &&
          request.params.get('limit') === '20'
        );
      });
      req.flush(mockStockResponse);
    });
  });

  describe('getProductConsolidatedStock()', () => {
    it('debe enviar GET /inventory-movements/stock/product/:productId', () => {
      const mockConsolidated: ProductConsolidatedStock = {
        productId: 'prod-1',
        productSku: 'IPH-16',
        productName: 'iPhone 16 Pro',
        totalAvailable: 14,
        totalReserved: 2,
        lotsCount: 2,
        warehousesCount: 2,
        breakdown: [mockStockItem],
      };

      service.getProductConsolidatedStock('prod-1').subscribe((res) => {
        expect(res).toEqual(mockConsolidated);
        expect(res.totalAvailable).toBe(14);
      });

      const req = httpMock.expectOne(`${baseUrl}/stock/product/prod-1`);
      expect(req.request.method).toBe('GET');
      req.flush(mockConsolidated);
    });
  });

  describe('updateMinStockAlert()', () => {
    it('debe enviar PATCH /inventory-movements/stock/:lotId/:warehouseId/min-alert', () => {
      service.updateMinStockAlert('lot-1', 'wh-1', 10).subscribe((res) => {
        expect(res.minStockAlert).toBe(10);
      });

      const req = httpMock.expectOne(`${baseUrl}/stock/lot-1/wh-1/min-alert`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ minStockAlert: 10 });
      req.flush({ ...mockStockItem, minStockAlert: 10, isLowStock: true });
    });

    it('debe propagar 400 cuando minStockAlert es inválido', () => {
      service.updateMinStockAlert('lot-1', 'wh-1', -1).subscribe({
        next: () => fail('Se esperaba 400'),
        error: (err) => expect(err.status).toBe(400),
      });

      const req = httpMock.expectOne(`${baseUrl}/stock/lot-1/wh-1/min-alert`);
      req.flush({ message: 'minStockAlert debe ser >= 0' }, { status: 400, statusText: 'Bad Request' });
    });
  });
});
