import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import {
  OrderCancelDialogComponent,
  OrderCancelDialogData,
} from './order-cancel-dialog.component';
import { OrdersService } from '../../../../../core/services/orders/orders.service';
import { OrderDetail } from '../../../../../core/models/order.models';

describe('OrderCancelDialogComponent', () => {
  let component: OrderCancelDialogComponent;
  let fixture: ComponentFixture<OrderCancelDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<OrderCancelDialogComponent>>;
  let ordersServiceSpy: jasmine.SpyObj<OrdersService>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockCancelledOrder = {
    id: 'ord-1',
    orderNumber: 'ORD-20261122-0001',
    statusCode: 'cancelled',
    statusName: 'Cancelada',
    cancellationReason: 'Pago no confirmado',
  } as OrderDetail;

  function setup(data: OrderCancelDialogData = {
    orderId: 'ord-1',
    orderNumber: 'ORD-20261122-0001',
    isQuote: false,
    total: 1500,
  }) {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    ordersServiceSpy = jasmine.createSpyObj('OrdersService', ['updateStatus']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);
    ordersServiceSpy.updateStatus.and.returnValue(of(mockCancelledOrder));

    TestBed.configureTestingModule({
      imports: [OrderCancelDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: OrdersService, useValue: ordersServiceSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    fixture = TestBed.createComponent(OrderCancelDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe exigir motivo entre 3 y 150 caracteres y permitir aplicar chips rápidos', () => {
    setup();
    expect(component.isReasonValid()).toBeFalse();

    component.form.controls.cancellationReason.setValue('No');
    fixture.detectChanges();
    expect(component.isReasonValid()).toBeFalse();

    component.applyPreset('Pago no confirmado');
    fixture.detectChanges();
    expect(component.isReasonValid()).toBeTrue();
    expect(component.reasonText()).toBe('Pago no confirmado');
  });

  it('debe invocar PATCH /orders/:id/status con statusCode=cancelled y cerrar con el detalle actualizado', () => {
    setup();
    component.applyPreset('Pago no confirmado');
    component.onSubmit();

    expect(ordersServiceSpy.updateStatus).toHaveBeenCalledWith('ord-1', {
      statusCode: 'cancelled',
      cancellationReason: 'Pago no confirmado',
    });
    expect(dialogRefSpy.close).toHaveBeenCalledWith(mockCancelledOrder);
    expect(snackBarSpy.open).toHaveBeenCalled();
  });

  it('debe mostrar error del backend cuando falla la cancelación', () => {
    setup();
    ordersServiceSpy.updateStatus.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'La transición de estado solicitada no está permitida' },
          })
      )
    );

    component.applyPreset('Sin disponibilidad en bodega');
    component.onSubmit();
    fixture.detectChanges();

    expect(component.isSubmitting()).toBeFalse();
    expect(component.serverErrorMessage()).toBe(
      'La transición de estado solicitada no está permitida'
    );
    expect(dialogRefSpy.close).not.toHaveBeenCalled();
  });

  it('debe usar presets de cotización cuando isQuote=true', () => {
    setup({
      orderId: 'quote-1',
      orderNumber: 'COT-20261122-0001',
      isQuote: true,
    });
    expect(component.presets).toContain('Cotización expirada');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Cancelar Cotización');
  });
});
