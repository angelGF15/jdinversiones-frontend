import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import {
  SaleEditDialogComponent,
  SaleEditDialogData,
} from './sale-edit-dialog.component';
import { SalesService } from '../../../../../../core/services/sales/sales.service';
import { Sale } from '../../../../../../core/models/sale.models';
import { SalesChannel } from '../../../../../../core/models/sales-channel.models';

describe('SaleEditDialogComponent', () => {
  let component: SaleEditDialogComponent;
  let fixture: ComponentFixture<SaleEditDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<SaleEditDialogComponent>>;
  let salesServiceSpy: jasmine.SpyObj<SalesService>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockChannels: SalesChannel[] = [
    { id: 'ch-1', name: 'Tienda Física', code: 'store', isActive: true },
    { id: 'ch-2', name: 'WhatsApp', code: 'whatsapp', isActive: true },
  ];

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
    observations: 'Nota inicial',
    cancellationReason: null,
    cancelledAt: null,
    createdAt: '2026-11-21T15:00:00.000Z',
    updatedAt: '2026-11-21T15:00:00.000Z',
  };

  function setup(data: SaleEditDialogData = { sale: mockSale, channels: mockChannels }) {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    salesServiceSpy = jasmine.createSpyObj('SalesService', ['getChannels', 'update']);
    salesServiceSpy.getChannels.and.returnValue(of(mockChannels));
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    TestBed.configureTestingModule({
      imports: [SaleEditDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: SalesService, useValue: salesServiceSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    fixture = TestBed.createComponent(SaleEditDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe inicializar el formulario con channelId, saleDate y observations y mostrar aviso no monetario', () => {
    setup();
    expect(component.form.controls.channelId.value).toBe('ch-1');
    expect(component.form.controls.observations.value).toBe('Nota inicial');
    expect(fixture.nativeElement.textContent).toContain('Edición no monetaria');
  });

  it('debe enviar PATCH update() solo con campos no monetarios y cerrar con éxito', () => {
    setup();
    const updated = { ...mockSale, channelId: 'ch-2', observations: null };
    salesServiceSpy.update.and.returnValue(of(updated));

    component.form.controls.channelId.setValue('ch-2');
    component.form.controls.observations.setValue('   ');
    component.onSubmit();

    expect(salesServiceSpy.update).toHaveBeenCalledWith(
      'sale-1',
      jasmine.objectContaining({
        channelId: 'ch-2',
        observations: null,
      })
    );
    expect(dialogRefSpy.close).toHaveBeenCalledWith(updated);
  });

  it('debe mostrar error del servidor si PATCH update() falla', () => {
    setup();
    salesServiceSpy.update.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'Venta anulada no editable' } }))
    );

    component.onSubmit();
    expect(component.serverErrorMessage()).toBe('Venta anulada no editable');
    expect(dialogRefSpy.close).not.toHaveBeenCalled();
  });
});
