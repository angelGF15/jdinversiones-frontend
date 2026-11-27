import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import {
  ActivatedRoute,
  Router,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { OrderDetailComponent } from './order-detail.component';
import { OrdersService } from '../../../../core/services/orders/orders.service';
import { AuthState } from '../../../../core/auth/auth.state';
import { OrderDetail } from '../../../../core/models/order.models';

describe('OrderDetailComponent', () => {
  let component: OrderDetailComponent;
  let fixture: ComponentFixture<OrderDetailComponent>;
  let ordersServiceSpy: jasmine.SpyObj<OrdersService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;
  let paramMapSubject: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMapSubject: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const baseOrder: OrderDetail = {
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
    totalUnits: 2,
    failedNotificationsCount: 2,
    validUntil: null,
    createdAt: '2026-11-22T15:00:00.000Z',
    updatedAt: '2026-11-22T15:00:00.000Z',
    cartId: null,
    customerDocumentTypeCode: 'DNI',
    customerDocumentNumber: '0801-1990-12345',
    customerStatusCode: 'active',
    paymentMethodInstructions: 'BAC Credomatic #12345',
    notes: 'Llamar 10 minutos antes',
    internalNotes: 'Validar transferencia',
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
        quantity: 2,
        unitPrice: 14495,
        subtotal: 28990,
        stockAvailable: 5,
        hasStockIssue: false,
      },
    ],
    shippingAddress: {
      firstName: 'María',
      lastName: 'López',
      email: 'maria@example.com',
      phone: '+504 9999-1111',
      addressLine: 'Col. Palmira',
      city: 'Tegucigalpa',
      department: 'Francisco Morazán',
      country: 'Honduras',
      postalCode: '11101',
    },
    billingAddress: null,
    notifications: [
      {
        id: 'notif-email',
        orderId: 'ord-1',
        channelId: 'ch-1',
        channelCode: 'email',
        channelName: 'Correo electrónico',
        recipientTypeId: 'rt-1',
        recipientTypeCode: 'admin',
        recipientTypeName: 'Administrador',
        recipientContact: 'ventas@jdinversiones.hn',
        statusId: 'ns-2',
        statusCode: 'failed',
        statusName: 'Fallida',
        sentAt: null,
        createdAt: '2026-11-22T15:01:00.000Z',
      },
      {
        id: 'notif-wa',
        orderId: 'ord-1',
        channelId: 'ch-2',
        channelCode: 'whatsapp',
        channelName: 'WhatsApp',
        recipientTypeId: 'rt-1',
        recipientTypeCode: 'admin',
        recipientTypeName: 'Administrador',
        recipientContact: '+504 9999-2222',
        statusId: 'ns-2',
        statusCode: 'failed',
        statusName: 'Fallida',
        sentAt: null,
        createdAt: '2026-11-22T15:01:00.000Z',
      },
    ],
  };

  function setup(orderOverride?: Partial<OrderDetail>, tabQuery?: string) {
    paramMapSubject = new BehaviorSubject(convertToParamMap({ id: 'ord-1' }));
    queryParamMapSubject = new BehaviorSubject(
      convertToParamMap(tabQuery ? { tab: tabQuery } : {})
    );

    ordersServiceSpy = jasmine.createSpyObj('OrdersService', [
      'getById',
      'updateStatus',
      'updateInternalNotes',
      'retryNotification',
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

    const resolvedOrder: OrderDetail = { ...baseOrder, ...orderOverride };
    ordersServiceSpy.getById.and.returnValue(of(resolvedOrder));

    TestBed.configureTestingModule({
      imports: [OrderDetailComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: OrdersService, useValue: ordersServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMapSubject.asObservable(),
            queryParamMap: queryParamMapSubject.asObservable(),
          },
        },
      ],
    });

    router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    fixture = TestBed.createComponent(OrderDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe bloquear Confirmar Orden cuando existe hasStockIssue=true', () => {
    setup({
      items: [{ ...baseOrder.items[0], stockAvailable: 1, hasStockIssue: true }],
    });

    expect(component.hasAnyStockIssue()).toBeTrue();
    const confirmBtn = fixture.nativeElement.querySelector(
      '[data-testid="btn-confirm-order"]'
    ) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBeTrue();
    expect(
      fixture.nativeElement.querySelector('[data-testid="stock-issue-banner"]')
    ).toBeTruthy();
  });

  it('debe recargar el detalle cuando confirmar retorna 409 INSUFFICIENT_STOCK', () => {
    setup();
    dialogSpy.open.and.returnValue({ afterClosed: () => of(true) } as any);
    ordersServiceSpy.updateStatus.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'Stock consolidado insuficiente para confirmar la orden' },
          })
      )
    );

    component.onConfirmOrder();
    fixture.detectChanges();

    expect(component.actionErrorMessage()).toContain('Stock consolidado insuficiente');
    expect(ordersServiceSpy.getById).toHaveBeenCalledTimes(2);
  });

  it('debe guardar observaciones internas vía PATCH /orders/:id/internal-notes', () => {
    setup();
    ordersServiceSpy.updateInternalNotes.and.returnValue(
      of({ ...baseOrder, internalNotes: 'Transferencia confirmada por contabilidad' })
    );

    component.internalNotesControl.setValue('Transferencia confirmada por contabilidad');
    fixture.detectChanges();
    expect(component.hasInternalNotesChanges()).toBeTrue();

    component.onSaveInternalNotes();
    expect(ordersServiceSpy.updateInternalNotes).toHaveBeenCalledWith(
      'ord-1',
      'Transferencia confirmada por contabilidad'
    );
    expect(component.order()?.internalNotes).toBe('Transferencia confirmada por contabilidad');
  });

  it('debe abrir pestaña de notificaciones con ?tab=notifications, reintentar email fallido y mostrar link wa.me', () => {
    setup({}, 'notifications');
    expect(component.activeTab()).toBe('notifications');

    ordersServiceSpy.retryNotification.and.returnValue(
      of({
        sent: true,
        message: 'Reenviada correctamente',
        notification: {
          ...baseOrder.notifications[0],
          statusCode: 'sent',
          statusName: 'Enviada',
          sentAt: '2026-11-22T16:00:00.000Z',
        },
      })
    );

    const waLink = fixture.nativeElement.querySelector(
      '[data-testid="btn-whatsapp-notification"]'
    ) as HTMLAnchorElement;
    expect(waLink?.href).toContain('https://wa.me/50499992222');

    component.onRetryNotification(baseOrder.notifications[0]);
    fixture.detectChanges();

    expect(ordersServiceSpy.retryNotification).toHaveBeenCalledWith('ord-1', 'notif-email');
    expect(component.failedNotificationsCount()).toBe(1);
  });

  it('debe navegar a /admin/sales/register?fromOrderId= para órdenes confirmadas y cotizaciones', () => {
    setup({ statusCode: 'confirmed', statusName: 'Confirmada' });

    component.onConvertToSale();
    expect(router.navigate).toHaveBeenCalledWith(['/admin/sales/register'], {
      queryParams: { fromOrderId: 'ord-1' },
    });
  });

  it('debe mostrar Descargar PDF y Convertir en Venta cuando statusCode=quote', () => {
    setup({
      orderNumber: 'COT-20261122-0001',
      statusCode: 'quote',
      statusName: 'Cotización',
      validUntil: '2026-11-29',
    });

    const mockPdf = new Blob(['%PDF'], { type: 'application/pdf' });
    ordersServiceSpy.downloadQuotePdf.and.returnValue(
      of({ blob: mockPdf, filename: 'COT-20261122-0001.pdf' })
    );

    expect(component.isQuote()).toBeTrue();
    component.onDownloadQuotePdf();
    expect(ordersServiceSpy.downloadQuotePdf).toHaveBeenCalledWith('ord-1');
    expect(ordersServiceSpy.triggerFileDownload).toHaveBeenCalledWith(
      mockPdf,
      'COT-20261122-0001.pdf'
    );
  });
});
