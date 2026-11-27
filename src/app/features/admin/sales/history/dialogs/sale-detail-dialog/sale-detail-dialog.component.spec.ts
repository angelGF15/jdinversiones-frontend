import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import {
  SaleDetailDialogComponent,
  SaleDetailDialogData,
} from './sale-detail-dialog.component';
import { AuthState } from '../../../../../../core/auth/auth.state';
import { SalesService } from '../../../../../../core/services/sales/sales.service';
import { Sale } from '../../../../../../core/models/sale.models';

describe('SaleDetailDialogComponent', () => {
  let component: SaleDetailDialogComponent;
  let fixture: ComponentFixture<SaleDetailDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<SaleDetailDialogComponent>>;
  let salesServiceSpy: jasmine.SpyObj<SalesService>;
  let router: Router;

  const mockVoidedSale: Sale = {
    id: 'sale-1',
    saleNumber: 'VTA-20261121-0001',
    channelId: 'ch-2',
    channelName: 'WhatsApp',
    channelCode: 'whatsapp',
    warehouseId: 'wh-1',
    warehouseName: 'Bodega Central',
    customerId: null,
    sellerId: 'u-1',
    sellerName: 'Carlos Admin',
    saleDate: '2026-11-21T15:00:00Z',
    subtotal: 3000,
    discount: 200,
    total: 2800,
    statusId: 'st-2',
    statusCode: 'voided',
    statusName: 'Anulada',
    observations: 'Pedido por WhatsApp',
    cancellationReason: 'Cliente canceló la compra',
    cancelledAt: '2026-11-21T16:30:00Z',
    cancelledBy: 'u-1',
    cancelledByName: 'Carlos Admin',
    items: [
      {
        id: 'si-1',
        productId: 'p-1',
        productSku: 'IPH-16',
        productName: 'iPhone 16',
        lotId: 'lot-1',
        lotNumber: 'LOT-001',
        quantity: 2,
        unitPrice: 1500,
        unitCost: 1100,
        subtotal: 3000,
      },
    ],
    createdAt: '2026-11-21T15:00:00Z',
    updatedAt: '2026-11-21T16:30:00Z',
  };

  function setup(
    data: SaleDetailDialogData = { saleId: 'sale-1' },
    opts?: { saleOverride?: Partial<Sale>; canViewCustomer?: boolean }
  ) {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    salesServiceSpy = jasmine.createSpyObj('SalesService', ['getById']);
    const authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).profile = signal(null);
    const allowCustomer = opts?.canViewCustomer ?? true;
    authStateSpy.hasPermission.and.callFake((perm: string) =>
      perm === 'CUSTOMER_VIEW' ? allowCustomer : true
    );
    authStateSpy.hasAnyPermission.and.returnValue(true);

    salesServiceSpy.getById.and.returnValue(of({ ...mockVoidedSale, ...opts?.saleOverride }));

    TestBed.configureTestingModule({
      imports: [SaleDetailDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: SalesService, useValue: salesServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    router = TestBed.inject(Router);
    spyOn(router, 'navigate');
    fixture = TestBed.createComponent(SaleDetailDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe hidratar el detalle completo y renderizar ítems con lotNumber, unitCost y banner de anulación', () => {
    setup();

    expect(salesServiceSpy.getById).toHaveBeenCalledWith('sale-1');
    const html = fixture.nativeElement.textContent as string;
    expect(html).toContain('VTA-20261121-0001');
    expect(html).toContain('Consumidor Final');
    expect(html).toContain('LOT-001');
    expect(html).toContain('1,100.00');
    expect(html).toContain('Cliente canceló la compra');
    expect(html).toContain('Carlos Admin');
  });

  it('debe mostrar enlace clicable al perfil del cliente cuando existe customerId y permiso CUSTOMER_VIEW', () => {
    setup(
      { saleId: 'sale-1' },
      {
        saleOverride: { customerId: 'cust-99', customerName: 'Empresa Hondureña S.A.' },
        canViewCustomer: true,
      }
    );

    const linkBtn = fixture.nativeElement.querySelector(
      '[data-testid="btn-sale-customer-link"]'
    ) as HTMLButtonElement;
    expect(linkBtn).toBeTruthy();
    expect(linkBtn.textContent).toContain('Empresa Hondureña S.A.');

    linkBtn.click();
    expect(dialogRefSpy.close).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/admin/customers', 'cust-99']);
  });

  it('debe mostrar error si getById falla sin preview previo', () => {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    salesServiceSpy = jasmine.createSpyObj('SalesService', ['getById']);
    salesServiceSpy.getById.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'Venta no encontrada' } }))
    );

    TestBed.configureTestingModule({
      imports: [SaleDetailDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: SalesService, useValue: salesServiceSpy },
        { provide: MAT_DIALOG_DATA, useValue: { saleId: 'missing' } },
      ],
    });

    fixture = TestBed.createComponent(SaleDetailDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Venta no encontrada');
  });

  it('debe navegar a ficha del lote y cerrar el diálogo', () => {
    setup();
    component.navigateToLot('lot-1');
    expect(dialogRefSpy.close).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/admin/inventory/lots', 'lot-1']);
  });
});
