import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { CustomersService } from './customers.service';
import { environment } from '../../../../environments/environment';
import {
  CreateCustomerAddressRequest,
  CreateCustomerRequest,
  CustomerDetail,
  CustomerListResponse,
  CustomerPurchaseListResponse,
  ReplaceCustomerAddressRequest,
  UpdateCustomerRequest,
} from '../../models/customer.models';

describe('CustomersService', () => {
  let service: CustomersService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/customers`;

  const mockCustomerDetail: CustomerDetail = {
    id: 'cust-1',
    entityId: 'ent-1',
    entityTypeId: 'et-nat',
    entityTypeName: 'natural',
    firstName: 'María',
    lastName: 'Fernández',
    businessName: null,
    fullName: 'María Fernández',
    documentTypeId: 'dt-dni',
    documentTypeCode: 'DNI',
    documentTypeName: 'Documento Nacional de Identificación',
    documentNumber: '0801-1995-12345',
    email: 'maria@example.com',
    phone: '+504 9999-1111',
    notes: 'VIP',
    statusId: 'st-active',
    statusCode: 'active',
    statusName: 'Activo',
    isLinkedToUser: false,
    addressesCount: 1,
    salesCount: 2,
    ordersCount: 1,
    quotesCount: 1,
    totalSpent: 5400.5,
    createdAt: '2026-11-22T15:00:00.000Z',
    updatedAt: '2026-11-22T15:00:00.000Z',
    addresses: [
      {
        customerAddressId: 'ca-1',
        addressId: 'addr-1',
        label: 'Casa',
        isDefault: true,
        addressLine: 'Col. Palmira #12',
        city: 'Tegucigalpa',
        department: 'Francisco Morazán',
        country: 'Honduras',
        postalCode: '11101',
        createdAt: '2026-11-22T15:00:00.000Z',
      },
    ],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        CustomersService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(CustomersService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe consultar los catálogos de estados, tipos de entidad y tipos de documento', () => {
    service.getStatuses().subscribe((res) => {
      expect(res.length).toBe(1);
      expect(res[0].code).toBe('active');
    });
    const req1 = httpMock.expectOne(`${baseUrl}/statuses`);
    expect(req1.request.method).toBe('GET');
    req1.flush([{ id: 'st-active', code: 'active', name: 'Activo' }]);

    service.getEntityTypes().subscribe((res) => {
      expect(res.length).toBe(2);
    });
    const req2 = httpMock.expectOne(`${baseUrl}/entity-types`);
    expect(req2.request.method).toBe('GET');
    req2.flush([
      { id: 'et-nat', name: 'natural', isActive: true },
      { id: 'et-jur', name: 'juridica', isActive: true },
    ]);

    service.getDocumentTypes().subscribe((res) => {
      expect(res[0].code).toBe('DNI');
    });
    const req3 = httpMock.expectOne(`${baseUrl}/document-types`);
    expect(req3.request.method).toBe('GET');
    req3.flush([
      { id: 'dt-dni', code: 'DNI', name: 'DNI', isActive: true },
    ]);
  });

  it('debe listar clientes con query params limpios', () => {
    const mockList: CustomerListResponse = {
      items: [mockCustomerDetail],
      total: 1,
      page: 2,
      limit: 10,
      totalPages: 1,
    };

    service
      .list({
        search: ' María ',
        statusCode: 'ACTIVE',
        entityTypeId: 'et-nat',
        page: 2,
        limit: 10,
      })
      .subscribe((res) => {
        expect(res.items.length).toBe(1);
        expect(res.total).toBe(1);
      });

    const req = httpMock.expectOne((r) => r.url === baseUrl);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('10');
    expect(req.request.params.get('search')).toBe('María');
    expect(req.request.params.get('statusCode')).toBe('active');
    expect(req.request.params.get('entityTypeId')).toBe('et-nat');
    req.flush(mockList);
  });

  it('debe obtener detalle, crear, actualizar, cambiar estado y aplicar baja lógica', () => {
    service.getById('cust-1').subscribe((res) => {
      expect(res.id).toBe('cust-1');
    });
    const getReq = httpMock.expectOne(`${baseUrl}/cust-1`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockCustomerDetail);

    const createPayload: CreateCustomerRequest = {
      entityTypeId: 'et-nat',
      firstName: 'María',
      lastName: 'Fernández',
      email: 'maria@example.com',
    };
    service.create(createPayload).subscribe((res) => {
      expect(res.id).toBe('cust-1');
    });
    const createReq = httpMock.expectOne(baseUrl);
    expect(createReq.request.method).toBe('POST');
    expect(createReq.request.body).toEqual(createPayload);
    createReq.flush(mockCustomerDetail);

    const updatePayload: UpdateCustomerRequest = {
      phone: '+504 8888-2222',
      clearNotes: true,
    };
    service.update('cust-1', updatePayload).subscribe((res) => {
      expect(res.id).toBe('cust-1');
    });
    const updateReq = httpMock.expectOne(`${baseUrl}/cust-1`);
    expect(updateReq.request.method).toBe('PATCH');
    expect(updateReq.request.body).toEqual(updatePayload);
    updateReq.flush(mockCustomerDetail);

    service.updateStatus('cust-1', 'blocked').subscribe((res) => {
      expect(res.id).toBe('cust-1');
    });
    const statusReq = httpMock.expectOne(`${baseUrl}/cust-1/status`);
    expect(statusReq.request.method).toBe('PATCH');
    expect(statusReq.request.body).toEqual({ statusCode: 'blocked' });
    statusReq.flush(mockCustomerDetail);

    service.softDelete('cust-1', 'inactive').subscribe((res) => {
      expect(res.id).toBe('cust-1');
    });
    const deleteReq = httpMock.expectOne((r) => r.url === `${baseUrl}/cust-1`);
    expect(deleteReq.request.method).toBe('DELETE');
    expect(deleteReq.request.params.get('mode')).toBe('inactive');
    deleteReq.flush(mockCustomerDetail);
  });

  it('debe gestionar direcciones inmutables (add, replace, setDefault, remove)', () => {
    const addPayload: CreateCustomerAddressRequest = {
      addressLine: 'Col. Palmira #12',
      city: 'Tegucigalpa',
      department: 'Francisco Morazán',
      country: 'Honduras',
      label: 'Casa',
      isDefault: true,
    };
    service.addAddress('cust-1', addPayload).subscribe((res) => {
      expect(res.addresses.length).toBe(1);
    });
    const addReq = httpMock.expectOne(`${baseUrl}/cust-1/addresses`);
    expect(addReq.request.method).toBe('POST');
    expect(addReq.request.body).toEqual(addPayload);
    addReq.flush(mockCustomerDetail);

    const replacePayload: ReplaceCustomerAddressRequest = {
      addressLine: 'Blvd. Morazán #50',
      city: 'Tegucigalpa',
      department: 'Francisco Morazán',
      country: 'Honduras',
      label: 'Oficina',
    };
    service.replaceAddress('cust-1', 'ca-1', replacePayload).subscribe((res) => {
      expect(res.id).toBe('cust-1');
    });
    const replaceReq = httpMock.expectOne(`${baseUrl}/cust-1/addresses/ca-1`);
    expect(replaceReq.request.method).toBe('PUT');
    expect(replaceReq.request.body).toEqual(replacePayload);
    replaceReq.flush(mockCustomerDetail);

    service.setDefaultAddress('cust-1', 'ca-1').subscribe((res) => {
      expect(res.id).toBe('cust-1');
    });
    const defaultReq = httpMock.expectOne(`${baseUrl}/cust-1/addresses/ca-1/default`);
    expect(defaultReq.request.method).toBe('PATCH');
    expect(defaultReq.request.body).toEqual({});
    defaultReq.flush(mockCustomerDetail);

    service.removeAddress('cust-1', 'ca-1').subscribe((res) => {
      expect(res.id).toBe('cust-1');
    });
    const removeReq = httpMock.expectOne(`${baseUrl}/cust-1/addresses/ca-1`);
    expect(removeReq.request.method).toBe('DELETE');
    removeReq.flush(mockCustomerDetail);
  });

  it('debe consultar el historial unificado de compras con filtros', () => {
    const mockPurchases: CustomerPurchaseListResponse = {
      items: [
        {
          recordId: 'sale-1',
          source: 'sale',
          documentNumber: 'VTA-20261121-0001',
          operationDate: '2026-11-21T15:00:00.000Z',
          channelOrMethod: 'Tienda Física',
          statusCode: 'registered',
          statusName: 'Registrada',
          currency: 'HNL',
          subtotal: 2500,
          discount: 100,
          shippingCost: 0,
          total: 2400,
          itemsCount: 2,
          totalUnits: 3,
          notes: null,
          validUntil: null,
        },
      ],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    };

    service
      .listPurchases('cust-1', {
        source: 'sale',
        search: 'VTA',
        dateFrom: '2026-11-01',
        dateTo: '2026-11-30',
        page: 1,
        limit: 20,
      })
      .subscribe((res) => {
        expect(res.items.length).toBe(1);
        expect(res.items[0].source).toBe('sale');
      });

    const req = httpMock.expectOne((r) => r.url === `${baseUrl}/cust-1/purchases`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('source')).toBe('sale');
    expect(req.request.params.get('search')).toBe('VTA');
    expect(req.request.params.get('dateFrom')).toBe('2026-11-01');
    expect(req.request.params.get('dateTo')).toBe('2026-11-30');
    req.flush(mockPurchases);
  });

  it('debe exportar historial de compras como Blob extrayendo el filename de Content-Disposition', () => {
    const mockBlob = new Blob(['xlsx-data'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    service
      .exportPurchases('cust-1', { source: 'order', dateFrom: '2026-11-01' }, 'xlsx')
      .subscribe(({ blob, filename }) => {
        expect(blob).toEqual(mockBlob);
        expect(filename).toBe('compras-maria.xlsx');
      });

    const req = httpMock.expectOne((r) => r.url === `${baseUrl}/cust-1/purchases/export`);
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    expect(req.request.params.get('format')).toBe('xlsx');
    expect(req.request.params.get('source')).toBe('order');
    expect(req.request.params.get('dateFrom')).toBe('2026-11-01');

    req.flush(mockBlob, {
      headers: {
        'content-disposition': 'attachment; filename="compras-maria.xlsx"',
      },
    });
  });

  it('no debe ejecutar manipulación DOM en triggerFileDownload cuando corre en SSR (server)', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        CustomersService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });

    const serverService = TestBed.inject(CustomersService);
    const serverHttpMock = TestBed.inject(HttpTestingController);
    const createElementSpy = spyOn(document, 'createElement');

    serverService.triggerFileDownload(new Blob(['test']), 'test.csv');
    expect(createElementSpy).not.toHaveBeenCalled();

    serverHttpMock.verify();
  });
});
