import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import {
  WarehouseFormDialogComponent,
  WarehouseFormData,
} from './warehouse-form-dialog.component';
import { WarehousesService } from '../../../../../../core/services/warehouses/warehouses.service';
import { Warehouse, WarehouseStatus } from '../../../../../../core/models/warehouse.models';

describe('WarehouseFormDialogComponent', () => {
  let component: WarehouseFormDialogComponent;
  let fixture: ComponentFixture<WarehouseFormDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<WarehouseFormDialogComponent>>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockStatuses: WarehouseStatus[] = [
    { id: 'st-1', code: 'active', name: 'Activo' },
    { id: 'st-2', code: 'maintenance', name: 'Mantenimiento' },
    { id: 'st-3', code: 'inactive', name: 'Inactivo' },
    { id: 'st-4', code: 'closed', name: 'Cerrado' },
  ];

  const mockWarehouse: Warehouse = {
    id: 'wh-1',
    name: 'Bodega Central',
    address: 'Blvd. Suyapa',
    isMain: false,
    statusId: 'st-1',
    statusCode: 'active',
    statusName: 'Activo',
    productsWithStockCount: 3,
    totalUnitsAvailable: 25,
    totalUnitsReserved: 0,
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-15T12:00:00Z',
  };

  function setupTestBed(data: WarehouseFormData = { mode: 'create', statuses: mockStatuses }) {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', [
      'create',
      'update',
      'listStatuses',
    ]);
    warehousesServiceSpy.listStatuses.and.returnValue(of(mockStatuses));
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    TestBed.configureTestingModule({
      imports: [WarehouseFormDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: WarehousesService, useValue: warehousesServiceSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    fixture = TestBed.createComponent(WarehouseFormDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  describe('Modo Creación', () => {
    beforeEach(() => {
      setupTestBed({ mode: 'create', statuses: mockStatuses });
    });

    it('debe validar nombre obligatorio (min 2 chars)', () => {
      expect(component.form.valid).toBeFalse();
      component.form.controls.name.setValue('A');
      expect(component.form.controls.name.hasError('minlength')).toBeTrue();

      component.form.controls.name.setValue('Bodega Sur');
      expect(component.form.valid).toBeTrue();
    });

    it('debe forzar statusCode="active" y deshabilitar selector cuando isMain se activa', () => {
      component.form.controls.statusCode.setValue('maintenance');
      component.form.controls.isMain.setValue(true);

      expect(component.form.controls.statusCode.value).toBe('active');
      expect(component.form.controls.statusCode.disabled).toBeTrue();
      expect(component.isStatusOptionDisabled('maintenance')).toBeTrue();
    });

    it('debe enviar POST create() y cerrar diálogo con éxito', () => {
      const created = { ...mockWarehouse, id: 'wh-new', name: 'Bodega Sur' };
      warehousesServiceSpy.create.and.returnValue(of(created));

      component.form.controls.name.setValue('Bodega Sur');
      component.form.controls.address.setValue('Col. Miraflores');
      component.onSubmit();

      expect(warehousesServiceSpy.create).toHaveBeenCalledWith({
        name: 'Bodega Sur',
        address: 'Col. Miraflores',
        isMain: false,
        statusCode: 'active',
      });
      expect(dialogRefSpy.close).toHaveBeenCalledWith(created);
    });

    it('debe asignar error "duplicated" en el control name ante 409 Conflict por nombre duplicado', () => {
      warehousesServiceSpy.create.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { message: 'Ya existe un almacén con el nombre "Bodega Central"' },
            })
        )
      );

      component.form.controls.name.setValue('Bodega Central');
      component.onSubmit();

      expect(component.form.controls.name.hasError('duplicated')).toBeTrue();
      expect(dialogRefSpy.close).not.toHaveBeenCalled();

      component.form.controls.name.setValue('Bodega Central 2');
      expect(component.form.controls.name.hasError('duplicated')).toBeFalse();
    });
  });

  describe('Primer Almacén', () => {
    it('debe pre-marcar y bloquear isMain=true y statusCode="active" cuando isFirstWarehouse=true', () => {
      setupTestBed({ mode: 'create', statuses: mockStatuses, isFirstWarehouse: true });
      expect(component.form.controls.isMain.value).toBeTrue();
      expect(component.form.controls.isMain.disabled).toBeTrue();
      expect(component.form.controls.statusCode.value).toBe('active');
      expect(component.form.controls.statusCode.disabled).toBeTrue();
    });
  });

  describe('Modo Edición', () => {
    it('debe enviar address: null al limpiar la dirección en edición', () => {
      setupTestBed({ mode: 'edit', warehouse: mockWarehouse, statuses: mockStatuses });
      warehousesServiceSpy.update.and.returnValue(of({ ...mockWarehouse, address: null }));

      component.form.controls.address.setValue('   ');
      component.onSubmit();

      expect(warehousesServiceSpy.update).toHaveBeenCalledWith('wh-1', {
        name: 'Bodega Central',
        address: null,
        isMain: false,
        statusCode: 'active',
      });
      expect(dialogRefSpy.close).toHaveBeenCalled();
    });

    it('debe deshabilitar opción "closed" si el almacén tiene stock > 0', () => {
      setupTestBed({ mode: 'edit', warehouse: mockWarehouse, statuses: mockStatuses });
      expect(component.hasStock()).toBeTrue();
      expect(component.isStatusOptionDisabled('closed')).toBeTrue();
    });

    it('debe bloquear el switch isMain cuando se edita el almacén principal actual', () => {
      setupTestBed({
        mode: 'edit',
        warehouse: { ...mockWarehouse, isMain: true },
        statuses: mockStatuses,
      });

      expect(component.form.controls.isMain.disabled).toBeTrue();
      expect(component.form.controls.statusCode.disabled).toBeTrue();
    });
  });
});
