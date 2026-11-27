import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BehaviorSubject, of } from 'rxjs';

import { CustomerDetailComponent } from './customer-detail.component';
import { CustomersService } from '../../../../core/services/customers/customers.service';
import { AuthState } from '../../../../core/auth/auth.state';
import {
  CustomerAddress,
  CustomerDetail,
  CustomerPurchaseItem,
  CustomerPurchaseListResponse,
} from '../../../../core/models/customer.models';
import { ConfirmDialogComponent } from '../../../../shared/components';
import { CustomerAddressDialogComponent } from '../dialogs/customer-address-dialog/customer-address-dialog.component';

describe('CustomerDetailComponent', () => {
  let component: CustomerDetailComponent;
  let fixture: ComponentFixture<CustomerDetailComponent>;
  let customersServiceSpy: jasmine.SpyObj<CustomersService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;
  let paramMapSubject: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMapSubject: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const addrSecondary: CustomerAddress = {
    customerAddressId: 'ca-2',
    addressId: 'addr-2',
    label: 'Oficina',
    isDefault: false,
    addressLine: 'Blvd. Morazán #50',
    city: 'Tegucigalpa',
    department: 'Francisco Morazán',
    country: 'Honduras',
    postalCode: null,
    createdAt: '2026-11-22T16:00:00.000Z',
  };

  const addrDefault: CustomerAddress = {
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
  };

  const mockDetail: CustomerDetail = {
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
    documentTypeName: 'DNI',
    documentNumber: '0801-1995-12345',
    email: 'maria@example.com',
    phone: '+504 9999-1111',
    notes: 'VIP',
    statusId: 'st-1',
    statusCode: 'active',
    statusName: 'Activo',
    isLinkedToUser: true,
    addressesCount: 2,
    salesCount: 2,
    ordersCount: 1,
    quotesCount: 1,
    totalSpent: 7500,
    createdAt: '2026-11-22T15:00:00.000Z',
    updatedAt: '2026-11-22T15:00:00.000Z',
    addresses: [addrSecondary, addrDefault],
  };

  const mockPurchases: CustomerPurchaseItem[] = [
    {
      recordId: 'sale-uuid-1',
      source: 'sale',
      documentNumber: 'VTA-20261121-0001',
      operationDate: '2026-11-21T15:00:00.000Z',
      channelOrMethod: 'Tienda Física',
      statusCode: 'registered',
      statusName: 'Registrada',
      currency: 'HNL',
      subtotal: 2500,
      discount: 0,
      shippingCost: 0,
      total: 2500,
      itemsCount: 1,
      totalUnits: 2,
      notes: null,
      validUntil: null,
    },
    {
      recordId: 'order-uuid-1',
      source: 'order',
      documentNumber: 'ORD-20261122-0001',
      operationDate: '2026-11-22T15:00:00.000Z',
      channelOrMethod: 'Transferencia',
      statusCode: 'confirmed',
      statusName: 'Confirmada',
      currency: 'HNL',
      subtotal: 3000,
      discount: 0,
      shippingCost: 0,
      total: 3000,
      itemsCount: 2,
      totalUnits: 2,
      notes: null,
      validUntil: null,
    },
    {
      recordId: 'quote-uuid-1',
      source: 'quote',
      documentNumber: 'COT-20261122-0002',
      operationDate: '2026-11-22T16:00:00.000Z',
      channelOrMethod: 'Efectivo',
      statusCode: 'quote',
      statusName: 'Cotización',
      currency: 'HNL',
      subtotal: 2000,
      discount: 0,
      shippingCost: 0,
      total: 2000,
      itemsCount: 1,
      totalUnits: 1,
      notes: null,
      validUntil: '2026-11-29',
    },
  ];

  const mockPurchaseResponse: CustomerPurchaseListResponse = {
    items: mockPurchases,
    total: 3,
    page: 1,
    limit: 20,
    totalPages: 1,
  };

  function setup(initialTab: string | null = null): void {
    paramMapSubject = new BehaviorSubject(convertToParamMap({ id: 'cust-1' }));
    queryParamMapSubject = new BehaviorSubject(
      convertToParamMap(initialTab ? { tab: initialTab } : {})
    );

    customersServiceSpy = jasmine.createSpyObj('CustomersService', [
      'getById',
      'updateStatus',
      'softDelete',
      'setDefaultAddress',
      'removeAddress',
      'listPurchases',
      'exportPurchases',
      'triggerFileDownload',
    ]);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).profile = signal({
      userId: 'u-1',
      entityId: 'e-1',
      firstName: 'Admin',
      lastName: 'User',
      email: 'admin@jdinversiones.com',
      roles: ['admin'],
      permissions: ['CUSTOMER_VIEW', 'CUSTOMER_EDIT', 'CUSTOMER_DELETE'],
    });
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    customersServiceSpy.getById.and.returnValue(of(mockDetail));
    customersServiceSpy.listPurchases.and.returnValue(of(mockPurchaseResponse));

    TestBed.configureTestingModule({
      imports: [CustomerDetailComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: CustomersService, useValue: customersServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: paramMapSubject.value,
              queryParamMap: queryParamMapSubject.value,
            },
            paramMap: paramMapSubject.asObservable(),
            queryParamMap: queryParamMapSubject.asObservable(),
          },
        },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    });

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);

    fixture = TestBed.createComponent(CustomerDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe cargar el detalle del cliente y ordenar direcciones con isDefault primero', () => {
    setup();

    expect(customersServiceSpy.getById).toHaveBeenCalledWith('cust-1');
    expect(component.customer()?.fullName).toBe('María Fernández');
    expect(component.sortedAddresses()[0].customerAddressId).toBe('ca-1');
    expect(component.sortedAddresses()[0].isDefault).toBeTrue();
  });

  it('debe gestionar direcciones inmutables (agregar, reemplazar, marcar predeterminada y desvincular)', () => {
    setup('addresses');

    dialogSpy.open.and.returnValue({ afterClosed: () => of(null) } as any);
    component.onAddAddress();
    expect(dialogSpy.open).toHaveBeenCalledWith(
      CustomerAddressDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({ customerId: 'cust-1' }),
      })
    );

    component.onReplaceAddress(addrSecondary);
    expect(dialogSpy.open).toHaveBeenCalledWith(
      CustomerAddressDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({ customerId: 'cust-1', address: addrSecondary }),
      })
    );

    customersServiceSpy.setDefaultAddress.and.returnValue(of(mockDetail));
    component.onSetDefaultAddress(addrSecondary);
    expect(customersServiceSpy.setDefaultAddress).toHaveBeenCalledWith('cust-1', 'ca-2');

    dialogSpy.open.and.returnValue({ afterClosed: () => of(true) } as any);
    customersServiceSpy.removeAddress.and.returnValue(of(mockDetail));
    component.onRemoveAddress(addrSecondary);
    expect(dialogSpy.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({ isDestructive: true }),
      })
    );
    expect(customersServiceSpy.removeAddress).toHaveBeenCalledWith('cust-1', 'ca-2');
  });

  it('debe cargar y filtrar el historial de compras al abrir ?tab=purchases y exportar archivos', () => {
    setup('purchases');

    expect(customersServiceSpy.listPurchases).toHaveBeenCalledWith('cust-1', {
      page: 1,
      limit: 20,
    });
    expect(component.purchases().length).toBe(3);

    component.onSourceFilterChange('order');
    fixture.detectChanges();

    expect(customersServiceSpy.listPurchases).toHaveBeenCalledWith('cust-1', {
      source: 'order',
      page: 1,
      limit: 20,
    });

    const mockBlob = new Blob(['xlsx'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    customersServiceSpy.exportPurchases.and.returnValue(
      of({ blob: mockBlob, filename: 'historial.xlsx' })
    );

    component.onExportPurchases('xlsx');
    expect(customersServiceSpy.exportPurchases).toHaveBeenCalled();
    expect(customersServiceSpy.triggerFileDownload).toHaveBeenCalledWith(
      mockBlob,
      'historial.xlsx'
    );
  });

  it('debe navegar a /admin/sales/history?saleId= para ventas y a /admin/orders/:id para órdenes y cotizaciones', () => {
    setup('purchases');

    component.onOpenPurchaseDetail(mockPurchases[0]); // sale
    expect(router.navigate).toHaveBeenCalledWith(['/admin/sales/history'], {
      queryParams: { saleId: 'sale-uuid-1' },
    });

    component.onOpenPurchaseDetail(mockPurchases[1]); // order
    expect(router.navigate).toHaveBeenCalledWith(['/admin/orders', 'order-uuid-1']);

    component.onOpenPurchaseDetail(mockPurchases[2]); // quote
    expect(router.navigate).toHaveBeenCalledWith(['/admin/orders', 'quote-uuid-1']);
  });
});
