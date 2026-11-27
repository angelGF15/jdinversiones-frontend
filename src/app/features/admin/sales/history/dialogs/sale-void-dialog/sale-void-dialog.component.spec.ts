import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import {
  SaleVoidDialogComponent,
  SALE_VOID_REASON_PRESETS,
} from './sale-void-dialog.component';
import { SalesService } from '../../../../../../core/services/sales/sales.service';
import { Sale } from '../../../../../../core/models/sale.models';

describe('SaleVoidDialogComponent', () => {
  let component: SaleVoidDialogComponent;
  let fixture: ComponentFixture<SaleVoidDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<SaleVoidDialogComponent>>;
  let salesServiceSpy: jasmine.SpyObj<SalesService>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockSale: Sale = {
    id: 'sale-1',
    saleNumber: 'VTA-20261121-0001',
    channelId: 'ch-1',
    channelName: 'Tienda Física',
    channelCode: 'store',
    warehouseId: 'wh-1',
    warehouseName: 'Bodega Central',
    customerId: null,
    sellerId: 'u-1',
    sellerName: 'Carlos Admin',
    saleDate: '2026-11-21T15:00:00.000Z',
    subtotal: 1500,
    discount: 0,
    total: 1500,
    statusId: 'st-1',
    statusCode: 'registered',
    statusName: 'Registrada',
    observations: null,
    cancellationReason: null,
    cancelledAt: null,
    createdAt: '2026-11-21T15:00:00.000Z',
    updatedAt: '2026-11-21T15:00:00.000Z',
  };

  beforeEach(() => {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    salesServiceSpy = jasmine.createSpyObj('SalesService', ['voidSale']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    TestBed.configureTestingModule({
      imports: [SaleVoidDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: SalesService, useValue: salesServiceSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: MAT_DIALOG_DATA, useValue: { sale: mockSale } },
      ],
    });

    fixture = TestBed.createComponent(SaleVoidDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe exigir motivo de anulación de 3 a 150 caracteres y bloquear envío inválido', () => {
    expect(component.isReasonValid()).toBeFalse();
    component.form.controls.cancellationReason.setValue('ab');
    expect(component.isReasonValid()).toBeFalse();

    component.onSubmit();
    expect(salesServiceSpy.voidSale).not.toHaveBeenCalled();

    component.applyPreset(SALE_VOID_REASON_PRESETS[0]);
    expect(component.isReasonValid()).toBeTrue();
    expect(component.reasonLength()).toBe(SALE_VOID_REASON_PRESETS[0].length);
  });

  it('debe invocar voidSale() y cerrar con la venta anulada', () => {
    const voided: Sale = {
      ...mockSale,
      statusCode: 'voided',
      statusName: 'Anulada',
      cancellationReason: 'Cliente canceló la compra',
    };
    salesServiceSpy.voidSale.and.returnValue(of(voided));

    component.form.controls.cancellationReason.setValue('  Cliente canceló la compra  ');
    component.onSubmit();

    expect(salesServiceSpy.voidSale).toHaveBeenCalledWith('sale-1', {
      cancellationReason: 'Cliente canceló la compra',
    });
    expect(dialogRefSpy.close).toHaveBeenCalledWith(voided);
  });

  it('debe mostrar mensaje del servidor cuando voidSale() falla', () => {
    salesServiceSpy.voidSale.and.returnValue(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { message: 'La venta ya fue anulada' } })
      )
    );

    component.form.controls.cancellationReason.setValue('Motivo válido');
    component.onSubmit();

    expect(component.serverErrorMessage()).toBe('La venta ya fue anulada');
    expect(dialogRefSpy.close).not.toHaveBeenCalled();
  });
});
