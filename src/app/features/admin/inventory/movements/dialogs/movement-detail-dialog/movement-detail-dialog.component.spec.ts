import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { Router } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import {
  MovementDetailDialogComponent,
  MovementDetailDialogData,
} from './movement-detail-dialog.component';
import { InventoryMovementsService } from '../../../../../../core/services/inventory-movements/inventory-movements.service';
import { InventoryMovement } from '../../../../../../core/models/inventory-movement.models';

describe('MovementDetailDialogComponent', () => {
  let component: MovementDetailDialogComponent;
  let fixture: ComponentFixture<MovementDetailDialogComponent>;
  let movementsServiceSpy: jasmine.SpyObj<InventoryMovementsService>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<MovementDetailDialogComponent>>;
  let routerSpy: jasmine.SpyObj<Router>;

  const mockDetail: InventoryMovement = {
    id: 'mov-100',
    lotId: 'lot-10',
    lotNumber: 'LOT-2026-10',
    lotCostPrice: 1250.5,
    productId: 'prod-10',
    productSku: 'SKU-10',
    productName: 'Teclado Mecánico',
    warehouseId: 'wh-10',
    warehouseName: 'Almacén Norte',
    movementTypeId: 'mt-2',
    movementTypeName: 'Salida',
    quantity: 4,
    balanceBefore: 20,
    balanceAfter: 16,
    signedDelta: -4,
    reason: 'Merma / Daño: Caja húmeda en estante',
    referenceId: null,
    referenceType: 'manual',
    userId: 'usr-1',
    userFullName: 'María López',
    userEmail: 'maria@jdinversiones.com',
    createdAt: '2026-03-10T14:30:00Z',
  };

  function setup(data: MovementDetailDialogData = { movementId: 'mov-100' }): void {
    movementsServiceSpy = jasmine.createSpyObj('InventoryMovementsService', ['getById']);
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    movementsServiceSpy.getById.and.returnValue(of(mockDetail));

    TestBed.configureTestingModule({
      imports: [MovementDetailDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: InventoryMovementsService, useValue: movementsServiceSpy },
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: Router, useValue: routerSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    fixture = TestBed.createComponent(MovementDetailDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe consultar getById y renderizar reconstrucción de saldo, costo y motivo completo', () => {
    setup({ movementId: 'mov-100' });

    expect(movementsServiceSpy.getById).toHaveBeenCalledWith('mov-100');
    expect(component.movement()).toEqual(mockDetail);
    expect(component.isLoading()).toBeFalse();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('20');
    expect(text).toContain('-4');
    expect(text).toContain('16');
    expect(text).toContain('Merma / Daño: Caja húmeda en estante');
    expect(text).toContain('María López');
    expect(text).toContain('1,250.50');
  });

  it('debe mostrar error inline cuando falla la carga sin datos previos', () => {
    movementsServiceSpy = jasmine.createSpyObj('InventoryMovementsService', ['getById']);
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    movementsServiceSpy.getById.and.returnValue(
      throwError(
        () => new HttpErrorResponse({ status: 404, error: { message: 'Movimiento no encontrado' } })
      )
    );

    TestBed.configureTestingModule({
      imports: [MovementDetailDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: InventoryMovementsService, useValue: movementsServiceSpy },
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: Router, useValue: routerSpy },
        { provide: MAT_DIALOG_DATA, useValue: { movementId: 'missing' } },
      ],
    });

    fixture = TestBed.createComponent(MovementDetailDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Movimiento no encontrado');
  });

  it('debe cerrar el modal y navegar al lote o almacén al pulsar los accesos directos', () => {
    setup({ movementId: 'mov-100' });

    component.navigateToLot('lot-10');
    expect(dialogRefSpy.close).toHaveBeenCalled();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/inventory/lots', 'lot-10']);

    component.navigateToWarehouse('wh-10');
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/inventory/warehouses', 'wh-10']);
  });
});
