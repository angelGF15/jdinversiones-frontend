import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LotsService } from './lots.service';
import { environment } from '../../../../environments/environment';
import {
  Lot,
  LotDetail,
  LotListResponse,
  LotListQuery,
  CreateLotRequest,
  UpdateLotRequest,
} from '../../models/lot.models';

describe('LotsService', () => {
  let service: LotsService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/lots`;

  const mockLot: Lot = {
    id: 'lot-uuid-1',
    lotNumber: 'LOT-2026-001',
    productId: 'prod-uuid-1',
    productSku: 'IPH-16-PRO',
    productName: 'iPhone 16 Pro',
    costPrice: 25000,
    manufacturingDate: '2026-02-10',
    totalQuantityAvailable: 40,
    totalQuantityReserved: 5,
    warehousesCount: 2,
    movementsCount: 3,
    hasMovements: true,
    createdAt: '2026-02-15T10:00:00.000Z',
  };

  const mockLotDetail: LotDetail = {
    ...mockLot,
    productPrice: 32500,
    stocks: [
      {
        warehouseId: 'wh-1',
        warehouseName: 'Bodega Central',
        warehouseStatusCode: 'active',
        warehouseStatusName: 'Activo',
        isMainWarehouse: true,
        quantityAvailable: 30,
        quantityReserved: 5,
        minStockAlert: 5,
        isLowStock: false,
        updatedAt: '2026-02-15T12:00:00.000Z',
      },
    ],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        LotsService,
      ],
    });

    service = TestBed.inject(LotsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe instanciarse correctamente', () => {
    expect(service).toBeTruthy();
  });

  describe('list()', () => {
    it('debe aplicar page=1 y limit=20 por defecto cuando no se pasan filtros', () => {
      const mockRes: LotListResponse = {
        items: [mockLot],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      };

      service.list().subscribe((res) => {
        expect(res).toEqual(mockRes);
      });

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.method === 'GET' &&
          request.params.get('page') === '1' &&
          request.params.get('limit') === '20' &&
          !request.params.has('search') &&
          !request.params.has('productId') &&
          !request.params.has('warehouseId') &&
          !request.params.has('hasStock')
        );
      });
      req.flush(mockRes);
    });

    it('debe serializar search, productId, warehouseId, hasStock=true/false, page y limit', () => {
      const query: LotListQuery = {
        search: '  LOT-2026  ',
        productId: 'prod-1',
        warehouseId: 'wh-1',
        hasStock: false,
        page: 3,
        limit: 15,
      };

      service.list(query).subscribe();

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.params.get('search') === 'LOT-2026' &&
          request.params.get('productId') === 'prod-1' &&
          request.params.get('warehouseId') === 'wh-1' &&
          request.params.get('hasStock') === 'false' &&
          request.params.get('page') === '3' &&
          request.params.get('limit') === '15'
        );
      });
      expect(req.request.method).toBe('GET');
      req.flush({ items: [], total: 0, page: 3, limit: 15, totalPages: 0 });
    });
  });

  describe('listByProduct()', () => {
    it('debe consultar por productId con limit=100 y warehouseId opcional', () => {
      service.listByProduct('prod-1', 'wh-2').subscribe((items) => {
        expect(items).toEqual([mockLot]);
      });

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.params.get('productId') === 'prod-1' &&
          request.params.get('warehouseId') === 'wh-2' &&
          request.params.get('limit') === '100' &&
          request.params.get('page') === '1'
        );
      });
      req.flush({ items: [mockLot], total: 1, page: 1, limit: 100, totalPages: 1 });
    });

    it('debe omitir warehouseId si no se proporciona', () => {
      service.listByProduct('prod-1').subscribe();

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.params.get('productId') === 'prod-1' &&
          !request.params.has('warehouseId')
        );
      });
      expect(req.request.method).toBe('GET');
      req.flush({ items: [], total: 0, page: 1, limit: 100, totalPages: 0 });
    });
  });

  describe('getById()', () => {
    it('debe enviar GET /lots/:id y retornar LotDetail con stocks[]', () => {
      service.getById(mockLotDetail.id).subscribe((res) => {
        expect(res).toEqual(mockLotDetail);
        expect(res.stocks.length).toBe(1);
        expect(res.productPrice).toBe(32500);
      });

      const req = httpMock.expectOne(`${baseUrl}/${mockLotDetail.id}`);
      expect(req.request.method).toBe('GET');
      req.flush(mockLotDetail);
    });

    it('debe propagar error 404 cuando el lote no existe', () => {
      service.getById('missing').subscribe({
        next: () => fail('Se esperaba 404'),
        error: (err) => expect(err.status).toBe(404),
      });

      const req = httpMock.expectOne(`${baseUrl}/missing`);
      req.flush({ message: 'Lote no encontrado' }, { status: 404, statusText: 'Not Found' });
    });
  });

  describe('create()', () => {
    it('debe enviar POST /lots con distributions[] anidado', () => {
      const body: CreateLotRequest = {
        productId: 'prod-uuid-1',
        lotNumber: 'LOT-2026-001',
        costPrice: 25000,
        manufacturingDate: '2026-02-10',
        initialReason: 'Compra factura #101',
        distributions: [
          { warehouseId: 'wh-1', quantity: 30, minStockAlert: 5 },
          { warehouseId: 'wh-2', quantity: 10, minStockAlert: 3 },
        ],
      };

      service.create(body).subscribe((res) => {
        expect(res).toEqual(mockLotDetail);
      });

      const req = httpMock.expectOne(baseUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(body);
      req.flush(mockLotDetail);
    });

    it('debe propagar error 409 (LOT_NUMBER_DUPLICATED / MAIN_WAREHOUSE_REQUIRED)', () => {
      service
        .create({
          productId: 'prod-1',
          lotNumber: 'LOT-DUP',
          costPrice: 100,
        })
        .subscribe({
          next: () => fail('Se esperaba 409'),
          error: (err) => {
            expect(err.status).toBe(409);
            expect(err.error.message).toContain('MAIN_WAREHOUSE_REQUIRED');
          },
        });

      const req = httpMock.expectOne(baseUrl);
      req.flush(
        { message: 'MAIN_WAREHOUSE_REQUIRED: No existe almacén principal activo' },
        { status: 409, statusText: 'Conflict' }
      );
    });

    it('debe propagar error 400 Bad Request por distribución inválida', () => {
      service
        .create({
          productId: 'prod-1',
          lotNumber: 'LOT-1',
          costPrice: -10,
        })
        .subscribe({
          next: () => fail('Se esperaba 400'),
          error: (err) => expect(err.status).toBe(400),
        });

      const req = httpMock.expectOne(baseUrl);
      req.flush({ message: 'INVALID_LOT_COST' }, { status: 400, statusText: 'Bad Request' });
    });
  });

  describe('update()', () => {
    it('debe enviar PATCH /lots/:id con manufacturingDate: null y sin costPrice cuando no cambia', () => {
      const body: UpdateLotRequest = {
        lotNumber: 'LOT-2026-001-REV',
        manufacturingDate: null,
      };

      service.update(mockLot.id, body).subscribe((res) => {
        expect(res.lotNumber).toBe('LOT-2026-001-REV');
        expect(res.manufacturingDate).toBeNull();
      });

      const req = httpMock.expectOne(`${baseUrl}/${mockLot.id}`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual(body);
      expect('costPrice' in req.request.body).toBeFalse();
      req.flush({ ...mockLotDetail, lotNumber: 'LOT-2026-001-REV', manufacturingDate: null });
    });

    it('debe propagar error 409 LOT_COST_IMMUTABLE al intentar editar costo con movimientos', () => {
      service.update(mockLot.id, { costPrice: 26000 }).subscribe({
        next: () => fail('Se esperaba 409'),
        error: (err) => {
          expect(err.status).toBe(409);
          expect(err.error.message).toContain('movimientos');
        },
      });

      const req = httpMock.expectOne(`${baseUrl}/${mockLot.id}`);
      req.flush(
        { message: 'No se puede modificar el costo de un lote con movimientos' },
        { status: 409, statusText: 'Conflict' }
      );
    });
  });
});
