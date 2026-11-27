import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { Router } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import {
  ProductConsolidatedStockDialogComponent,
  ProductConsolidatedStockDialogData,
} from './product-consolidated-stock-dialog.component';
import { InventoryMovementsService } from '../../../../../../core/services/inventory-movements/inventory-movements.service';
import { ProductConsolidatedStock } from '../../../../../../core/models/inventory-movement.models';

describe('ProductConsolidatedStockDialogComponent', () => {
  let component: ProductConsolidatedStockDialogComponent;
  let fixture: ComponentFixture<ProductConsolidatedStockDialogComponent>;
  let movementsServiceSpy: jasmine.SpyObj<InventoryMovementsService>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<ProductConsolidatedStockDialogComponent>>;
  let routerSpy: jasmine.SpyObj<Router>;

  const mockConsolidated: ProductConsolidatedStock = {
    productId: 'prod-1',
    productSku: 'SKU-001',
    productName: 'Laptop Pro 16',
    totalAvailable: 23,
    totalReserved: 4,
    lotsCount: 2,
    warehousesCount: 2,
    breakdown: [
      {
        lotId: 'lot-1',
        lotNumber: 'LOT-A',
        productId: 'prod-1',
        productSku: 'SKU-001',
        productName: 'Laptop Pro 16',
        warehouseId: 'wh-1',
        warehouseName: 'Central',
        warehouseStatusCode: 'active',
        costPrice: 18000,
        manufacturingDate: null,
        quantityAvailable: 20,
        quantityReserved: 3,
        minStockAlert: 5,
        isLowStock: false,
        updatedAt: '2026-03-01T00:00:00Z',
      },
      {
        lotId: 'lot-2',
        lotNumber: 'LOT-B',
        productId: 'prod-1',
        productSku: 'SKU-001',
        productName: 'Laptop Pro 16',
        warehouseId: 'wh-2',
        warehouseName: 'Sucursal Sur',
        warehouseStatusCode: 'maintenance',
        costPrice: 18500,
        manufacturingDate: null,
        quantityAvailable: 3,
        quantityReserved: 1,
        minStockAlert: 5,
        isLowStock: true,
        updatedAt: '2026-03-02T00:00:00Z',
      },
    ],
  };

  function setup(shouldError = false): void {
    movementsServiceSpy = jasmine.createSpyObj('InventoryMovementsService', [
      'getProductConsolidatedStock',
    ]);
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    if (shouldError) {
      movementsServiceSpy.getProductConsolidatedStock.and.returnValue(
        throwError(
          () => new HttpErrorResponse({ status: 500, error: { message: 'Error consolidado' } })
        )
      );
    } else {
      movementsServiceSpy.getProductConsolidatedStock.and.returnValue(of(mockConsolidated));
    }

    const data: ProductConsolidatedStockDialogData = {
      productId: 'prod-1',
      productName: 'Laptop Pro 16',
      productSku: 'SKU-001',
    };

    TestBed.configureTestingModule({
      imports: [ProductConsolidatedStockDialogComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: InventoryMovementsService, useValue: movementsServiceSpy },
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: Router, useValue: routerSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });

    fixture = TestBed.createComponent(ProductConsolidatedStockDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe consultar getProductConsolidatedStock y mostrar KPIs y desglose por lote/almacén', () => {
    setup();

    expect(movementsServiceSpy.getProductConsolidatedStock).toHaveBeenCalledWith('prod-1');
    expect(component.consolidated()).toEqual(mockConsolidated);

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('23');
    expect(text).toContain('4');
    expect(text).toContain('LOT-A');
    expect(text).toContain('LOT-B');
    expect(text).toContain('Stock bajo');
    expect(text).toContain('Mantenimiento');
  });

  it('debe mostrar mensaje de error cuando falla la consulta', () => {
    setup(true);
    expect(component.errorMessage()).toBe('Error consolidado');
    expect(component.isLoading()).toBeFalse();
  });

  it('debe navegar al lote y cerrar el diálogo al hacer clic en un lote', () => {
    setup();
    component.navigateToLot('lot-1');

    expect(dialogRefSpy.close).toHaveBeenCalled();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/inventory/lots', 'lot-1']);
  });
});
