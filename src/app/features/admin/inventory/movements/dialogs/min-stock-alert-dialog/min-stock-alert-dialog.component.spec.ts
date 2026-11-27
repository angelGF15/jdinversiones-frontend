import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import {
  MinStockAlertDialogComponent,
  MinStockAlertDialogData,
} from './min-stock-alert-dialog.component';
import { InventoryMovementsService } from '../../../../../../core/services/inventory-movements/inventory-movements.service';
import { InventoryStockItem } from '../../../../../../core/models/inventory-movement.models';

describe('MinStockAlertDialogComponent', () => {
  let component: MinStockAlertDialogComponent;
  let fixture: ComponentFixture<MinStockAlertDialogComponent>;
  let movementsServiceSpy: jasmine.SpyObj<InventoryMovementsService>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<MinStockAlertDialogComponent>>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockStockItem: InventoryStockItem = {
    lotId: 'lot-1',
    lotNumber: 'LOT-001',
    productId: 'prod-1',
    productSku: 'SKU-001',
    productName: 'Monitor 27"',
    warehouseId: 'wh-1',
    warehouseName: 'Bodega Principal',
    warehouseStatusCode: 'active',
    costPrice: 5400,
    manufacturingDate: null,
    quantityAvailable: 8,
    quantityReserved: 1,
    minStockAlert: 5,
    isLowStock: false,
    updatedAt: '2026-03-01T00:00:00Z',
  };

  beforeEach(() => {
    movementsServiceSpy = jasmine.createSpyObj('InventoryMovementsService', [
      'updateMinStockAlert',
    ]);
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    const data: MinStockAlertDialogData = { stockItem: mockStockItem };

    TestBed.configureTestingModule({
      imports: [MinStockAlertDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: InventoryMovementsService, useValue: movementsServiceSpy },
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    fixture = TestBed.createComponent(MinStockAlertDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe inicializar el umbral actual y previsualizar si activará alerta de stock bajo', () => {
    expect(component.form.get('minStockAlert')?.value).toBe(5);
    expect(component.willTriggerLowStock()).toBeFalse();

    component.form.get('minStockAlert')?.setValue(10);
    fixture.detectChanges();
    expect(component.willTriggerLowStock()).toBeTrue();
  });

  it('debe rechazar valores negativos y no enviar el formulario', () => {
    component.form.get('minStockAlert')?.setValue(-2);
    fixture.detectChanges();

    expect(component.form.invalid).toBeTrue();
    component.onSubmit();
    expect(movementsServiceSpy.updateMinStockAlert).not.toHaveBeenCalled();
  });

  it('debe actualizar el umbral y cerrar el diálogo con el registro actualizado', () => {
    const updated: InventoryStockItem = {
      ...mockStockItem,
      minStockAlert: 10,
      isLowStock: true,
    };
    movementsServiceSpy.updateMinStockAlert.and.returnValue(of(updated));

    component.form.get('minStockAlert')?.setValue(10);
    component.onSubmit();

    expect(movementsServiceSpy.updateMinStockAlert).toHaveBeenCalledWith('lot-1', 'wh-1', 10);
    expect(snackBarSpy.open).toHaveBeenCalled();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(updated);
  });

  it('debe mostrar error inline cuando el backend rechaza la actualización', () => {
    movementsServiceSpy.updateMinStockAlert.and.returnValue(
      throwError(
        () => new HttpErrorResponse({ status: 400, error: { message: 'Umbral inválido' } })
      )
    );

    component.form.get('minStockAlert')?.setValue(3);
    component.onSubmit();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Umbral inválido');
    expect(dialogRefSpy.close).not.toHaveBeenCalled();
  });
});
