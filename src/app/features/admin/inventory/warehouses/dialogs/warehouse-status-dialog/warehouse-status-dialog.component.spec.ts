import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import {
  WarehouseStatusDialogComponent,
  WarehouseStatusDialogData,
} from './warehouse-status-dialog.component';
import { WarehousesService } from '../../../../../../core/services/warehouses/warehouses.service';
import { Warehouse, WarehouseStatus } from '../../../../../../core/models/warehouse.models';

describe('WarehouseStatusDialogComponent', () => {
  let component: WarehouseStatusDialogComponent;
  let fixture: ComponentFixture<WarehouseStatusDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<WarehouseStatusDialogComponent>>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockStatuses: WarehouseStatus[] = [
    { id: 'st-1', code: 'active', name: 'Activo' },
    { id: 'st-2', code: 'maintenance', name: 'Mantenimiento' },
    { id: 'st-3', code: 'inactive', name: 'Inactivo' },
    { id: 'st-4', code: 'closed', name: 'Cerrado' },
  ];

  const baseWarehouse: Warehouse = {
    id: 'wh-2',
    name: 'Sucursal Norte',
    address: 'San Pedro Sula',
    isMain: false,
    statusId: 'st-1',
    statusCode: 'active',
    statusName: 'Activo',
    productsWithStockCount: 0,
    totalUnitsAvailable: 0,
    totalUnitsReserved: 0,
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-15T12:00:00Z',
  };

  function setupTestBed(data: WarehouseStatusDialogData) {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', ['setStatus', 'listStatuses']);
    warehousesServiceSpy.listStatuses.and.returnValue(of(mockStatuses));
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    TestBed.configureTestingModule({
      imports: [WarehouseStatusDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: WarehousesService, useValue: warehousesServiceSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    fixture = TestBed.createComponent(WarehouseStatusDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe inicializar con el estado actual y permitir seleccionar "closed" si stock = 0', () => {
    setupTestBed({ warehouse: baseWarehouse, statuses: mockStatuses });

    expect(component.selectedStatusCode()).toBe('active');
    expect(component.hasChanged()).toBeFalse();
    expect(component.hasStock()).toBeFalse();
    expect(component.isOptionDisabled('closed')).toBeFalse();

    component.selectStatus('closed');
    expect(component.selectedStatusCode()).toBe('closed');
    expect(component.hasChanged()).toBeTrue();
  });

  it('debe deshabilitar la opción "closed" cuando el almacén tiene stock > 0', () => {
    setupTestBed({
      warehouse: { ...baseWarehouse, totalUnitsAvailable: 10, totalUnitsReserved: 2 },
      statuses: mockStatuses,
    });

    expect(component.hasStock()).toBeTrue();
    expect(component.isOptionDisabled('closed')).toBeTrue();

    component.selectStatus('closed');
    expect(component.selectedStatusCode()).toBe('active');
  });

  it('debe enviar setStatus() y cerrar el modal al guardar cambio a Mantenimiento', () => {
    setupTestBed({ warehouse: baseWarehouse, statuses: mockStatuses });
    const updated: Warehouse = { ...baseWarehouse, statusCode: 'maintenance', statusName: 'Mantenimiento' };
    warehousesServiceSpy.setStatus.and.returnValue(of(updated));

    component.selectStatus('maintenance');
    component.onSubmit();

    expect(warehousesServiceSpy.setStatus).toHaveBeenCalledWith('wh-2', 'maintenance');
    expect(dialogRefSpy.close).toHaveBeenCalledWith(updated);
    expect(snackBarSpy.open).toHaveBeenCalledWith(
      jasmine.stringContaining('Mantenimiento'),
      'Cerrar',
      jasmine.any(Object)
    );
  });

  it('debe mostrar error inline en el modal ante 409 Conflict sin cerrarlo', () => {
    setupTestBed({ warehouse: baseWarehouse, statuses: mockStatuses });
    warehousesServiceSpy.setStatus.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'WAREHOUSE_HAS_ACTIVE_STOCK: El almacén aún tiene existencias' },
          })
      )
    );

    component.selectStatus('closed');
    component.onSubmit();

    expect(component.errorMessage()).toContain('WAREHOUSE_HAS_ACTIVE_STOCK');
    expect(dialogRefSpy.close).not.toHaveBeenCalled();
  });

  it('debe cerrar con null al cancelar', () => {
    setupTestBed({ warehouse: baseWarehouse, statuses: mockStatuses });
    component.onCancel();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(null);
  });
});
