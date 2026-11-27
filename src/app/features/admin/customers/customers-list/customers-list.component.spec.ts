import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject, of } from 'rxjs';

import { CustomersListComponent } from './customers-list.component';
import { CustomersService } from '../../../../core/services/customers/customers.service';
import { AuthState } from '../../../../core/auth/auth.state';
import {
  CustomerDetail,
  CustomerListItem,
  CustomerListResponse,
  CustomerStatusOption,
  DocumentTypeOption,
  EntityTypeOption,
} from '../../../../core/models/customer.models';
import { ConfirmDialogComponent } from '../../../../shared/components';
import { CustomerFormDialogComponent } from '../dialogs/customer-form-dialog/customer-form-dialog.component';

describe('CustomersListComponent', () => {
  let component: CustomersListComponent;
  let fixture: ComponentFixture<CustomersListComponent>;
  let customersServiceSpy: jasmine.SpyObj<CustomersService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;
  let queryParamsSubject: Subject<Record<string, string>>;

  const mockStatuses: CustomerStatusOption[] = [
    { id: 'st-1', code: 'active', name: 'Activo' },
    { id: 'st-2', code: 'inactive', name: 'Inactivo' },
    { id: 'st-3', code: 'blocked', name: 'Bloqueado' },
  ];

  const mockEntityTypes: EntityTypeOption[] = [
    { id: 'et-nat', name: 'natural', isActive: true },
    { id: 'et-jur', name: 'juridica', isActive: true },
  ];

  const mockDocumentTypes: DocumentTypeOption[] = [
    { id: 'dt-dni', code: 'DNI', name: 'DNI', isActive: true },
  ];

  const mockCustomers: CustomerListItem[] = [
    {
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
      notes: null,
      statusId: 'st-1',
      statusCode: 'active',
      statusName: 'Activo',
      isLinkedToUser: false,
      addressesCount: 1,
      salesCount: 3,
      ordersCount: 1,
      quotesCount: 0,
      totalSpent: 4500,
      createdAt: '2026-11-22T15:00:00.000Z',
      updatedAt: '2026-11-22T15:00:00.000Z',
    },
    {
      id: 'cust-2',
      entityId: 'ent-2',
      entityTypeId: 'et-jur',
      entityTypeName: 'juridica',
      firstName: null,
      lastName: null,
      businessName: 'Comercial S.A.',
      fullName: 'Comercial S.A.',
      documentTypeId: null,
      documentTypeCode: null,
      documentTypeName: null,
      documentNumber: null,
      email: null,
      phone: '+504 2222-4444',
      notes: null,
      statusId: 'st-3',
      statusCode: 'blocked',
      statusName: 'Bloqueado',
      isLinkedToUser: true,
      addressesCount: 0,
      salesCount: 1,
      ordersCount: 0,
      quotesCount: 1,
      totalSpent: 1500,
      createdAt: '2026-11-22T15:00:00.000Z',
      updatedAt: '2026-11-22T15:00:00.000Z',
    },
  ];

  const mockResponse: CustomerListResponse = {
    items: mockCustomers,
    total: 2,
    page: 1,
    limit: 20,
    totalPages: 1,
  };

  function setup(permissions: string[] = ['CUSTOMER_VIEW', 'CUSTOMER_CREATE', 'CUSTOMER_EDIT', 'CUSTOMER_DELETE']): void {
    queryParamsSubject = new Subject<Record<string, string>>();
    customersServiceSpy = jasmine.createSpyObj('CustomersService', [
      'getStatuses',
      'getEntityTypes',
      'getDocumentTypes',
      'list',
      'updateStatus',
      'softDelete',
    ]);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).profile = signal({
      userId: 'u-1',
      entityId: 'e-1',
      firstName: 'Admin',
      lastName: 'User',
      email: 'admin@jdinversiones.com',
      roles: ['admin'],
      permissions,
    });
    authStateSpy.hasPermission.and.callFake((perm: string) => permissions.includes(perm));
    authStateSpy.hasAnyPermission.and.callFake((perms: string[]) =>
      perms.some((p) => permissions.includes(p))
    );

    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    customersServiceSpy.getStatuses.and.returnValue(of(mockStatuses));
    customersServiceSpy.getEntityTypes.and.returnValue(of(mockEntityTypes));
    customersServiceSpy.getDocumentTypes.and.returnValue(of(mockDocumentTypes));
    customersServiceSpy.list.and.returnValue(of(mockResponse));

    TestBed.configureTestingModule({
      imports: [CustomersListComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: CustomersService, useValue: customersServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParams: {} },
            queryParams: queryParamsSubject.asObservable(),
          },
        },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    });

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);

    fixture = TestBed.createComponent(CustomersListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('debe cargar catálogos, listado y calcular KPIs de página', () => {
    setup();

    expect(customersServiceSpy.getStatuses).toHaveBeenCalled();
    expect(customersServiceSpy.getEntityTypes).toHaveBeenCalled();
    expect(customersServiceSpy.getDocumentTypes).toHaveBeenCalled();
    expect(customersServiceSpy.list).toHaveBeenCalled();
    expect(component.items().length).toBe(2);
    expect(component.activePageCount()).toBe(1);
    expect(component.blockedPageCount()).toBe(1);
    expect(component.pageTotalSpent()).toBe(6000);
  });

  it('debe ocultar el botón Nuevo Cliente cuando falta el permiso CUSTOMER_CREATE', () => {
    setup(['CUSTOMER_VIEW']);
    const html = fixture.nativeElement as HTMLElement;
    expect(html.textContent).not.toContain('Nuevo Cliente');
  });

  it('debe abrir CustomerFormDialogComponent al crear cliente', () => {
    setup();
    dialogSpy.open.and.returnValue({ afterClosed: () => of(null) } as any);

    component.onCreateCustomer();

    expect(dialogSpy.open).toHaveBeenCalledWith(
      CustomerFormDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({
          entityTypes: mockEntityTypes,
          documentTypes: mockDocumentTypes,
        }),
      })
    );
  });

  it('debe pedir confirmación con ConfirmDialogComponent antes de bloquear y ejecutar updateStatus', () => {
    setup();
    dialogSpy.open.and.returnValue({ afterClosed: () => of(true) } as any);
    customersServiceSpy.updateStatus.and.returnValue(
      of({ ...mockCustomers[0], statusCode: 'blocked', addresses: [] } as CustomerDetail)
    );

    component.onRequestStatusChange(mockCustomers[0], 'blocked');

    expect(dialogSpy.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({ isDestructive: true }),
      })
    );
    expect(customersServiceSpy.updateStatus).toHaveBeenCalledWith('cust-1', 'blocked');
  });

  it('debe navegar al detalle e historial (?tab=purchases)', () => {
    setup();

    component.onOpenDetail(mockCustomers[0]);
    expect(router.navigate).toHaveBeenCalledWith(['/admin/customers', 'cust-1']);

    component.onOpenPurchases(mockCustomers[0]);
    expect(router.navigate).toHaveBeenCalledWith(['/admin/customers', 'cust-1'], {
      queryParams: { tab: 'purchases' },
    });
  });
});
