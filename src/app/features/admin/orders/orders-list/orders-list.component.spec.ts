import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject, of } from 'rxjs';

import { OrdersListComponent } from './orders-list.component';
import { OrdersService } from '../../../../core/services/orders/orders.service';
import { AuthState } from '../../../../core/auth/auth.state';
import { OrderListItem, OrderListResponse } from '../../../../core/models/order.models';
import { QuoteCreateDialogComponent } from '../dialogs/quote-create-dialog/quote-create-dialog.component';

describe('OrdersListComponent', () => {
  let component: OrdersListComponent;
  let fixture: ComponentFixture<OrdersListComponent>;
  let ordersServiceSpy: jasmine.SpyObj<OrdersService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;
  let queryParamsSubject: Subject<Record<string, string>>;

  const mockOrders: OrderListItem[] = [
    {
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
      subtotal: 18500,
      shippingCost: 150,
      discount: 0,
      total: 18650,
      itemsCount: 1,
      totalUnits: 1,
      failedNotificationsCount: 2,
      validUntil: null,
      createdAt: '2026-11-22T15:00:00.000Z',
      updatedAt: '2026-11-22T15:00:00.000Z',
    },
    {
      id: 'cot-1',
      orderNumber: 'COT-20261122-0001',
      customerId: null,
      customerName: 'Consumidor Final',
      isGuest: true,
      customerEmail: null,
      customerPhone: null,
      paymentMethodId: 'pm-2',
      paymentMethodName: 'Efectivo',
      checkoutTypeId: 'ct-2',
      checkoutTypeCode: 'admin',
      checkoutTypeName: 'Panel Administrativo',
      statusId: 'st-5',
      statusCode: 'quote',
      statusName: 'Cotización',
      currency: 'HNL',
      subtotal: 32000,
      shippingCost: 0,
      discount: 1000,
      total: 31000,
      itemsCount: 1,
      totalUnits: 1,
      failedNotificationsCount: 0,
      validUntil: '2026-11-29',
      createdAt: '2026-11-22T16:00:00.000Z',
      updatedAt: '2026-11-22T16:00:00.000Z',
    },
  ];

  const mockResponse: OrderListResponse = {
    items: mockOrders,
    total: 2,
    page: 1,
    limit: 20,
    totalPages: 1,
  };

  beforeEach(() => {
    queryParamsSubject = new Subject<Record<string, string>>();
    ordersServiceSpy = jasmine.createSpyObj('OrdersService', [
      'list',
      'getStatuses',
      'getCheckoutTypes',
      'getPaymentMethods',
      'downloadQuotePdf',
      'triggerFileDownload',
    ]);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).profile = signal({
      userId: 'u-1',
      entityId: 'e-1',
      firstName: 'Admin',
      lastName: 'User',
      email: 'admin@jdinversiones.hn',
      roles: ['admin'],
      permissions: ['ORDER_VIEW', 'ORDER_EDIT', 'SALES_CREATE', 'CUSTOMER_VIEW'],
    });
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    ordersServiceSpy.list.and.returnValue(of(mockResponse));
    ordersServiceSpy.getStatuses.and.returnValue(
      of([
        { id: 'st-1', code: 'pending', name: 'Pendiente' },
        { id: 'st-5', code: 'quote', name: 'Cotización' },
      ])
    );
    ordersServiceSpy.getCheckoutTypes.and.returnValue(
      of([
        { id: 'ct-1', code: 'public', name: 'Tienda Pública', description: null, isActive: true },
        { id: 'ct-2', code: 'admin', name: 'Panel Administrativo', description: null, isActive: true },
      ])
    );
    ordersServiceSpy.getPaymentMethods.and.returnValue(
      of([{ id: 'pm-1', name: 'Transferencia bancaria', instructions: null, isActive: true }])
    );

    TestBed.configureTestingModule({
      imports: [OrdersListComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: OrdersService, useValue: ordersServiceSpy },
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

    fixture = TestBed.createComponent(OrdersListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe cargar listado, diferenciar ORD- vs COT- y calcular KPIs de página', () => {
    expect(ordersServiceSpy.list).toHaveBeenCalled();
    expect(ordersServiceSpy.getPaymentMethods).toHaveBeenCalled();
    expect(component.items().length).toBe(2);
    expect(component.pendingPageCount()).toBe(1);
    expect(component.quotesPageCount()).toBe(1);
    expect(component.failedAlertsPageCount()).toBe(2);
    expect(component.activePageTotal()).toBe(49650);

    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('ORD-20261122-0001');
    expect(html).toContain('COT-20261122-0001');
    expect(html).toContain('2 fallidas');
  });

  it('debe navegar a detalle con ?tab=notifications al pulsar badge de notificaciones fallidas', () => {
    const event = new MouseEvent('click');
    component.onOpenNotifications(mockOrders[0], event);

    expect(router.navigate).toHaveBeenCalledWith(['/admin/orders', 'ord-1'], {
      queryParams: { tab: 'notifications' },
    });
  });

  it('debe descargar PDF rápido únicamente para cotizaciones (statusCode=quote)', () => {
    const mockPdf = new Blob(['%PDF'], { type: 'application/pdf' });
    ordersServiceSpy.downloadQuotePdf.and.returnValue(
      of({ blob: mockPdf, filename: 'COT-20261122-0001.pdf' })
    );

    const event = new MouseEvent('click');
    component.onDownloadQuotePdf(mockOrders[0], event);
    expect(ordersServiceSpy.downloadQuotePdf).not.toHaveBeenCalled();

    component.onDownloadQuotePdf(mockOrders[1], event);
    expect(ordersServiceSpy.downloadQuotePdf).toHaveBeenCalledWith('cot-1');
    expect(ordersServiceSpy.triggerFileDownload).toHaveBeenCalledWith(
      mockPdf,
      'COT-20261122-0001.pdf'
    );
  });

  it('debe abrir QuoteCreateDialogComponent en modo full desde el botón Nueva Cotización', () => {
    dialogSpy.open.and.returnValue({ afterClosed: () => of(null) } as any);

    component.onOpenNewQuoteDialog();
    expect(dialogSpy.open).toHaveBeenCalledWith(
      QuoteCreateDialogComponent,
      jasmine.objectContaining({
        data: { mode: 'full' },
      })
    );
  });

  it('debe actualizar rango de fechas en queryState', () => {
    component.onDateRangeChange({ dateFrom: '2026-11-01', dateTo: '2026-11-30' });
    expect(component.dateFrom()).toBe('2026-11-01');
    expect(component.dateTo()).toBe('2026-11-30');
  });
});
