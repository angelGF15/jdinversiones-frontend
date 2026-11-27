import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WarehousesService } from './warehouses.service';
import { environment } from '../../../../environments/environment';
import {
  WarehouseStatus,
  Warehouse,
  WarehouseListResponse,
  WarehouseListQuery,
  CreateWarehouseRequest,
  UpdateWarehouseRequest,
} from '../../models/warehouse.models';

describe('WarehousesService', () => {
  let service: WarehousesService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/warehouses`;

  const mockStatuses: WarehouseStatus[] = [
    { id: 'st-1', code: 'active', name: 'Activo' },
    { id: 'st-2', code: 'maintenance', name: 'Mantenimiento' },
    { id: 'st-3', code: 'inactive', name: 'Inactivo' },
    { id: 'st-4', code: 'closed', name: 'Cerrado' },
  ];

  const mockWarehouse: Warehouse = {
    id: 'wh-uuid-1',
    name: 'Bodega Central Tegucigalpa',
    address: 'Blvd. Suyapa, Km 2',
    isMain: true,
    statusId: 'st-1',
    statusCode: 'active',
    statusName: 'Activo',
    productsWithStockCount: 12,
    totalUnitsAvailable: 250,
    totalUnitsReserved: 10,
    inventory: [
      {
        lotId: 'lot-1',
        lotNumber: 'LOT-2026-001',
        productId: 'prod-1',
        productSku: 'SKU-001',
        productName: 'iPhone 16 Pro',
        costPrice: 25000,
        manufacturingDate: '2026-01-15',
        quantityAvailable: 25,
        quantityReserved: 2,
        minStockAlert: 5,
        isLowStock: false,
        updatedAt: '2026-10-15T12:00:00.000Z',
      },
    ],
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-15T12:00:00.000Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        WarehousesService,
      ],
    });

    service = TestBed.inject(WarehousesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe instanciarse correctamente', () => {
    expect(service).toBeTruthy();
  });

  describe('listStatuses()', () => {
    it('debe realizar GET /warehouses/statuses y retornar el arreglo plano', () => {
      service.listStatuses().subscribe((statuses) => {
        expect(statuses).toEqual(mockStatuses);
        expect(statuses.length).toBe(4);
      });

      const req = httpMock.expectOne(`${baseUrl}/statuses`);
      expect(req.request.method).toBe('GET');
      req.flush(mockStatuses);
    });
  });

  describe('list()', () => {
    it('debe aplicar paginación por defecto (page=1, limit=20) si la consulta está vacía', () => {
      const mockResponse: WarehouseListResponse = {
        items: [mockWarehouse],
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
          !request.params.has('search') &&
          !request.params.has('statusId') &&
          !request.params.has('statusCode') &&
          !request.params.has('isMain')
        );
      });
      req.flush(mockResponse);
    });

    it('debe serializar search, statusId, statusCode, isMain=false, page y limit', () => {
      const query: WarehouseListQuery = {
        search: '  Central  ',
        statusId: 'st-2',
        statusCode: 'maintenance',
        isMain: false,
        page: 2,
        limit: 10,
      };

      service.list(query).subscribe();

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.params.get('search') === 'Central' &&
          request.params.get('statusId') === 'st-2' &&
          request.params.get('statusCode') === 'maintenance' &&
          request.params.get('isMain') === 'false' &&
          request.params.get('page') === '2' &&
          request.params.get('limit') === '10'
        );
      });
      expect(req.request.method).toBe('GET');
      req.flush({ items: [], total: 0, page: 2, limit: 10, totalPages: 0 });
    });

    it('debe omitir search vacío o compuesto solo por espacios', () => {
      service.list({ search: '   ', isMain: null }).subscribe();

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          !request.params.has('search') &&
          !request.params.has('isMain')
        );
      });
      expect(req.request.method).toBe('GET');
      req.flush({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 });
    });
  });

  describe('listActive()', () => {
    it('debe consultar statusCode=active y limit=100 y retornar items', () => {
      service.listActive().subscribe((items) => {
        expect(items).toEqual([mockWarehouse]);
      });

      const req = httpMock.expectOne((request) => {
        return (
          request.url === baseUrl &&
          request.params.get('statusCode') === 'active' &&
          request.params.get('limit') === '100' &&
          request.params.get('page') === '1'
        );
      });
      req.flush({ items: [mockWarehouse], total: 1, page: 1, limit: 100, totalPages: 1 });
    });
  });

  describe('getById()', () => {
    it('debe realizar GET /warehouses/:id y retornar el detalle con inventory[]', () => {
      service.getById(mockWarehouse.id).subscribe((res) => {
        expect(res).toEqual(mockWarehouse);
        expect(res.inventory?.length).toBe(1);
      });

      const req = httpMock.expectOne(`${baseUrl}/${mockWarehouse.id}`);
      expect(req.request.method).toBe('GET');
      req.flush(mockWarehouse);
    });

    it('debe propagar error 404 cuando el almacén no existe', () => {
      service.getById('missing-id').subscribe({
        next: () => fail('Se esperaba 404'),
        error: (err) => expect(err.status).toBe(404),
      });

      const req = httpMock.expectOne(`${baseUrl}/missing-id`);
      req.flush({ message: 'Almacén no encontrado' }, { status: 404, statusText: 'Not Found' });
    });
  });

  describe('create()', () => {
    it('debe enviar POST /warehouses y retornar el almacén creado', () => {
      const body: CreateWarehouseRequest = {
        name: 'Sucursal Norte',
        address: 'San Pedro Sula',
        isMain: false,
        statusCode: 'active',
      };

      service.create(body).subscribe((res) => {
        expect(res).toEqual(mockWarehouse);
      });

      const req = httpMock.expectOne(baseUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(body);
      req.flush(mockWarehouse);
    });

    it('debe propagar error 409 Conflict si el nombre ya existe', () => {
      service.create({ name: 'Bodega Central' }).subscribe({
        next: () => fail('Se esperaba 409'),
        error: (err) => {
          expect(err.status).toBe(409);
          expect(err.error.message).toContain('Ya existe un almacén');
        },
      });

      const req = httpMock.expectOne(baseUrl);
      req.flush(
        { message: 'Ya existe un almacén con ese nombre' },
        { status: 409, statusText: 'Conflict' }
      );
    });
  });

  describe('update()', () => {
    it('debe enviar PATCH /warehouses/:id incluyendo address: null para limpiar dirección', () => {
      const body: UpdateWarehouseRequest = { name: 'Central Renovada', address: null };

      service.update(mockWarehouse.id, body).subscribe((res) => {
        expect(res.address).toBeNull();
      });

      const req = httpMock.expectOne(`${baseUrl}/${mockWarehouse.id}`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ name: 'Central Renovada', address: null });
      req.flush({ ...mockWarehouse, name: 'Central Renovada', address: null });
    });
  });

  describe('setMain()', () => {
    it('debe enviar PATCH /warehouses/:id/main con cuerpo vacío', () => {
      service.setMain('wh-2').subscribe((res) => {
        expect(res.isMain).toBeTrue();
      });

      const req = httpMock.expectOne(`${baseUrl}/wh-2/main`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({});
      req.flush({ ...mockWarehouse, id: 'wh-2', isMain: true });
    });
  });

  describe('setStatus()', () => {
    it('debe enviar PATCH /warehouses/:id/status con statusCode', () => {
      service.setStatus('wh-2', 'maintenance').subscribe((res) => {
        expect(res.statusCode).toBe('maintenance');
      });

      const req = httpMock.expectOne(`${baseUrl}/wh-2/status`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ statusCode: 'maintenance' });
      req.flush({ ...mockWarehouse, id: 'wh-2', statusCode: 'maintenance' });
    });

    it('debe propagar error 400 o 409 al intentar cerrar el almacén principal o con stock', () => {
      service.setStatus(mockWarehouse.id, 'closed').subscribe({
        next: () => fail('Se esperaba 409'),
        error: (err) => expect(err.status).toBe(409),
      });

      const req = httpMock.expectOne(`${baseUrl}/${mockWarehouse.id}/status`);
      req.flush(
        { message: 'No se puede desactivar el almacén principal' },
        { status: 409, statusText: 'Conflict' }
      );
    });
  });

  describe('remove()', () => {
    it('debe enviar DELETE /warehouses/:id y retornar mensaje de confirmación', () => {
      service.remove('wh-2').subscribe((res) => {
        expect(res.message).toBe('Almacén eliminado correctamente');
      });

      const req = httpMock.expectOne(`${baseUrl}/wh-2`);
      expect(req.request.method).toBe('DELETE');
      req.flush({ message: 'Almacén eliminado correctamente' });
    });

    it('debe propagar error 409 si el almacén tiene inventario o historial', () => {
      service.remove(mockWarehouse.id).subscribe({
        next: () => fail('Se esperaba 409'),
        error: (err) => expect(err.status).toBe(409),
      });

      const req = httpMock.expectOne(`${baseUrl}/${mockWarehouse.id}`);
      req.flush(
        { message: 'El almacén tiene historial o inventario asociado' },
        { status: 409, statusText: 'Conflict' }
      );
    });
  });
});
