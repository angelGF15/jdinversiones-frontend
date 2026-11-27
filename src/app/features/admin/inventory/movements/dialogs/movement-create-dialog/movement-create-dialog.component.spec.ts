import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import {
  MovementCreateDialogComponent,
  MovementCreateDialogData,
} from './movement-create-dialog.component';
import { InventoryMovementsService } from '../../../../../../core/services/inventory-movements/inventory-movements.service';
import { WarehousesService } from '../../../../../../core/services/warehouses/warehouses.service';
import { ProductsService } from '../../../../../../core/services/products/products.service';
import { LotsService } from '../../../../../../core/services/lots/lots.service';
import {
  InventoryMovement,
  InventoryStockListResponse,
  MovementType,
} from '../../../../../../core/models/inventory-movement.models';
import { Warehouse } from '../../../../../../core/models/warehouse.models';
import { ProductListResponse } from '../../../../../../core/models/product.models';
import { Lot, LotListResponse } from '../../../../../../core/models/lot.models';

describe('MovementCreateDialogComponent', () => {
  let component: MovementCreateDialogComponent;
  let fixture: ComponentFixture<MovementCreateDialogComponent>;
  let movementsServiceSpy: jasmine.SpyObj<InventoryMovementsService>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let lotsServiceSpy: jasmine.SpyObj<LotsService>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<MovementCreateDialogComponent>>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockWarehouses: Warehouse[] = [
    {
      id: 'wh-1',
      name: 'Bodega Central',
      address: 'Tegucigalpa',
      isMain: true,
      statusId: 'st-1',
      statusCode: 'active',
      statusName: 'Activo',
      productsWithStockCount: 3,
      totalUnitsAvailable: 50,
      totalUnitsReserved: 2,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  const mockProductsResponse: ProductListResponse = {
    items: [
      {
        id: 'prod-1',
        sku: 'SKU-001',
        name: 'Laptop Pro',
        slug: 'laptop-pro',
        price: 25000,
        costPrice: 18000,
        isFeatured: false,
        statusId: 'ps-1',
        statusCode: 'active',
        categoryId: 'cat-1',
        categoryName: 'Laptops',
        brandId: 'br-1',
        brandName: 'Dell',
        primaryImageUrl: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ],
    total: 1,
    page: 1,
    limit: 100,
    totalPages: 1,
  };

  const mockLot: Lot = {
    id: 'lot-1',
    lotNumber: 'LOT-2026-01',
    productId: 'prod-1',
    productSku: 'SKU-001',
    productName: 'Laptop Pro',
    costPrice: 18000,
    manufacturingDate: '2026-01-10',
    totalQuantityAvailable: 10,
    totalQuantityReserved: 0,
    warehousesCount: 1,
    movementsCount: 1,
    hasMovements: true,
    createdAt: '2026-01-10T00:00:00Z',
  };

  const mockLotsResponse: LotListResponse = {
    items: [mockLot],
    total: 1,
    page: 1,
    limit: 100,
    totalPages: 1,
  };

  const mockTypes: MovementType[] = [
    { id: 'mt-1', name: 'Entrada' },
    { id: 'mt-2', name: 'Salida' },
    { id: 'mt-3', name: 'Ajuste' },
  ];

  const buildStockRes = (quantityAvailable: number): InventoryStockListResponse => ({
    items: [
      {
        lotId: 'lot-1',
        lotNumber: 'LOT-2026-01',
        productId: 'prod-1',
        productSku: 'SKU-001',
        productName: 'Laptop Pro',
        warehouseId: 'wh-1',
        warehouseName: 'Bodega Central',
        warehouseStatusCode: 'active',
        costPrice: 18000,
        manufacturingDate: '2026-01-10',
        quantityAvailable,
        quantityReserved: 0,
        minStockAlert: 5,
        isLowStock: quantityAvailable <= 5,
        updatedAt: '2026-02-01T00:00:00Z',
      },
    ],
    total: 1,
    page: 1,
    limit: 1,
    totalPages: 1,
  });

  const mockCreatedMovement: InventoryMovement = {
    id: 'mov-1',
    lotId: 'lot-1',
    lotNumber: 'LOT-2026-01',
    productId: 'prod-1',
    productSku: 'SKU-001',
    productName: 'Laptop Pro',
    warehouseId: 'wh-1',
    warehouseName: 'Bodega Central',
    movementTypeId: 'mt-1',
    movementTypeName: 'Entrada',
    quantity: 5,
    balanceBefore: 10,
    balanceAfter: 15,
    signedDelta: 5,
    reason: 'Conteo físico',
    referenceId: null,
    referenceType: 'manual',
    userId: 'user-1',
    userFullName: 'Admin JD',
    userEmail: 'admin@jdinversiones.com',
    createdAt: '2026-02-10T10:00:00Z',
  };

  function setup(dialogData: MovementCreateDialogData | null = null): void {
    movementsServiceSpy = jasmine.createSpyObj('InventoryMovementsService', [
      'listTypes',
      'listStock',
      'create',
    ]);
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', ['listActive']);
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['list']);
    lotsServiceSpy = jasmine.createSpyObj('LotsService', ['list', 'listByProduct']);
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    warehousesServiceSpy.listActive.and.returnValue(of(mockWarehouses));
    productsServiceSpy.list.and.returnValue(of(mockProductsResponse));
    lotsServiceSpy.list.and.returnValue(of(mockLotsResponse));
    lotsServiceSpy.listByProduct.and.returnValue(of([mockLot]));
    movementsServiceSpy.listTypes.and.returnValue(of(mockTypes));
    movementsServiceSpy.listStock.and.returnValue(of(buildStockRes(10)));
    movementsServiceSpy.create.and.returnValue(of(mockCreatedMovement));

    TestBed.configureTestingModule({
      imports: [MovementCreateDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: InventoryMovementsService, useValue: movementsServiceSpy },
        { provide: WarehousesService, useValue: warehousesServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: LotsService, useValue: lotsServiceSpy },
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: MAT_DIALOG_DATA, useValue: dialogData },
      ],
    });

    fixture = TestBed.createComponent(MovementCreateDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe cargar catálogos activos y calcular el saldo en vivo al pre-cargar lote y almacén', () => {
    setup({ productId: 'prod-1', lotId: 'lot-1', warehouseId: 'wh-1' });

    expect(warehousesServiceSpy.listActive).toHaveBeenCalled();
    expect(lotsServiceSpy.listByProduct).toHaveBeenCalledWith('prod-1');
    expect(movementsServiceSpy.listStock).toHaveBeenCalledWith({
      lotId: 'lot-1',
      warehouseId: 'wh-1',
      page: 1,
      limit: 1,
    });
    expect(component.currentBalance()).toBe(10);
    expect(component.projectedBalance()).toBe(11);
    expect(component.isNegativeBalance()).toBeFalse();
  });

  it('debe exigir adjustmentDirection únicamente cuando el tipo es "Ajuste"', () => {
    setup({ lotId: 'lot-1', warehouseId: 'wh-1' });

    component.selectMovementType('Ajuste');
    fixture.detectChanges();

    expect(component.isAdjustmentType()).toBeTrue();
    expect(component.form.get('adjustmentDirection')?.invalid).toBeTrue();
    expect(component.canSubmit()).toBeFalse();

    component.selectAdjustmentDirection('decrement');
    fixture.detectChanges();

    expect(component.effectiveDelta()).toBe(-1);
    expect(component.projectedBalance()).toBe(9);
    expect(component.canSubmit()).toBeTrue();

    // Al volver a Entrada limpia y quita el validador de adjustmentDirection
    component.selectMovementType('Entrada');
    fixture.detectChanges();
    expect(component.selectedDirection()).toBeNull();
    expect(component.form.get('adjustmentDirection')?.valid).toBeTrue();
  });

  it('debe bloquear el envío y mostrar alerta si la salida/decremento deja el saldo en negativo', () => {
    setup({ lotId: 'lot-1', warehouseId: 'wh-1' });

    component.selectMovementType('Salida');
    component.form.get('quantity')?.setValue(15);
    fixture.detectChanges();

    expect(component.projectedBalance()).toBe(-5);
    expect(component.isNegativeBalance()).toBeTrue();
    expect(component.canSubmit()).toBeFalse();
  });

  it('debe validar el motivo obligatorio (Brecha P-8: 3 a 150 caracteres y "Otro" obligatorio)', () => {
    setup({ lotId: 'lot-1', warehouseId: 'wh-1' });

    component.form.get('reasonPreset')?.setValue('Otro');
    component.form.get('notes')?.setValue('ab');
    fixture.detectChanges();

    expect(component.reasonValidationError()).toContain('al menos 3 caracteres');
    expect(component.canSubmit()).toBeFalse();

    component.form.get('notes')?.setValue('a'.repeat(151));
    fixture.detectChanges();
    expect(component.reasonValidationError()).toContain('150 caracteres');
    expect(component.canSubmit()).toBeFalse();

    component.form.get('notes')?.setValue('Reubicación por inventario anual');
    fixture.detectChanges();
    expect(component.reasonValidationError()).toBeNull();
    expect(component.canSubmit()).toBeTrue();
  });

  it('debe refrescar automáticamente el saldo actual ante 409 INSUFFICIENT_STOCK sin cerrar el diálogo', () => {
    setup({ lotId: 'lot-1', warehouseId: 'wh-1' });
    component.selectMovementType('Salida');
    component.form.get('quantity')?.setValue(8);
    fixture.detectChanges();

    movementsServiceSpy.listStock.calls.reset();
    movementsServiceSpy.listStock.and.returnValue(of(buildStockRes(3)));
    movementsServiceSpy.create.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'INSUFFICIENT_STOCK: Saldo disponible insuficiente (3)' },
          })
      )
    );

    component.onSubmit();
    fixture.detectChanges();

    expect(component.errorMessage()).toContain('INSUFFICIENT_STOCK');
    expect(movementsServiceSpy.listStock).toHaveBeenCalledTimes(1);
    expect(component.currentBalance()).toBe(3);
    expect(component.isNegativeBalance()).toBeTrue();
    expect(dialogRefSpy.close).not.toHaveBeenCalled();
  });

  it('debe enviar el movimiento válido y cerrar el diálogo con la respuesta creada', () => {
    setup({ lotId: 'lot-1', warehouseId: 'wh-1' });
    component.form.get('quantity')?.setValue(5);
    component.form.get('notes')?.setValue('Revisión mensual');
    fixture.detectChanges();

    component.onSubmit();

    expect(movementsServiceSpy.create).toHaveBeenCalledWith({
      lotId: 'lot-1',
      warehouseId: 'wh-1',
      movementTypeId: 'mt-1',
      movementTypeName: 'Entrada',
      quantity: 5,
      reason: 'Conteo físico',
      notes: 'Revisión mensual',
    });
    expect(snackBarSpy.open).toHaveBeenCalled();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(mockCreatedMovement);
  });
});
