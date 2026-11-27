import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of, Subject } from 'rxjs';

import { StockBalancesTabComponent } from './stock-balances-tab.component';
import { InventoryMovementsService } from '../../../../../../core/services/inventory-movements/inventory-movements.service';
import { WarehousesService } from '../../../../../../core/services/warehouses/warehouses.service';
import { ProductsService } from '../../../../../../core/services/products/products.service';
import { AuthState } from '../../../../../../core/auth/auth.state';
import {
  InventoryStockItem,
  InventoryStockListResponse,
} from '../../../../../../core/models/inventory-movement.models';
import {
  MinStockAlertDialogComponent,
  MovementCreateDialogComponent,
  ProductConsolidatedStockDialogComponent,
} from '../../dialogs';

describe('StockBalancesTabComponent', () => {
  let component: StockBalancesTabComponent;
  let fixture: ComponentFixture<StockBalancesTabComponent>;
  let movementsServiceSpy: jasmine.SpyObj<InventoryMovementsService>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let queryParamsSubject: Subject<any>;

  const activeLowStockItem: InventoryStockItem = {
    lotId: 'lot-1',
    lotNumber: 'LOT-001',
    productId: 'prod-1',
    productSku: 'SKU-001',
    productName: 'Laptop Pro',
    warehouseId: 'wh-1',
    warehouseName: 'Bodega Central',
    warehouseStatusCode: 'active',
    costPrice: 15000,
    manufacturingDate: null,
    quantityAvailable: 3,
    quantityReserved: 1,
    minStockAlert: 5,
    isLowStock: true,
    updatedAt: '2026-03-01T00:00:00Z',
  };

  const inactiveWarehouseItem: InventoryStockItem = {
    lotId: 'lot-2',
    lotNumber: 'LOT-002',
    productId: 'prod-1',
    productSku: 'SKU-001',
    productName: 'Laptop Pro',
    warehouseId: 'wh-2',
    warehouseName: 'Bodega Sur',
    warehouseStatusCode: 'maintenance',
    costPrice: 15000,
    manufacturingDate: null,
    quantityAvailable: 0,
    quantityReserved: 0,
    minStockAlert: 5,
    isLowStock: true,
    updatedAt: '2026-03-02T00:00:00Z',
  };

  const mockStockResponse: InventoryStockListResponse = {
    items: [activeLowStockItem, inactiveWarehouseItem],
    total: 2,
    page: 1,
    limit: 20,
    totalPages: 1,
  };

  beforeEach(() => {
    queryParamsSubject = new Subject<any>();

    movementsServiceSpy = jasmine.createSpyObj('InventoryMovementsService', ['listStock']);
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', ['list']);
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['list']);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).profile = signal({
      userId: 'admin-1',
      permissions: ['INVENTORY_VIEW', 'INVENTORY_CREATE', 'INVENTORY_EDIT'],
    });
    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);

    movementsServiceSpy.listStock.and.returnValue(of(mockStockResponse));
    warehousesServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );
    productsServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    TestBed.configureTestingModule({
      imports: [StockBalancesTabComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: InventoryMovementsService, useValue: movementsServiceSpy },
        { provide: WarehousesService, useValue: warehousesServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParams: { tab: 'stock' } },
            queryParams: queryParamsSubject.asObservable(),
          },
        },
        { provide: MatDialog, useValue: dialogSpy },
      ],
    });

    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

    fixture = TestBed.createComponent(StockBalancesTabComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe renderizar existencias con badges Stock bajo, Agotado y estado del almacén', () => {
    expect(movementsServiceSpy.listStock).toHaveBeenCalled();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Stock bajo');
    expect(text).toContain('Agotado');
    expect(text).toContain('Mantenimiento');
  });

  it('debe impedir abrir el diálogo de ajuste cuando el almacén no está activo', () => {
    expect(component.isWarehouseActive(inactiveWarehouseItem)).toBeFalse();
    component.onOpenAdjustStock(inactiveWarehouseItem);
    expect(dialogSpy.open).not.toHaveBeenCalled();

    const afterClosedRef = { afterClosed: () => of(null) } as MatDialogRef<any>;
    dialogSpy.open.and.returnValue(afterClosedRef);
    component.onOpenAdjustStock(activeLowStockItem);
    expect(dialogSpy.open).toHaveBeenCalledWith(
      MovementCreateDialogComponent,
      jasmine.objectContaining({
        data: {
          lotId: 'lot-1',
          warehouseId: 'wh-1',
          productId: 'prod-1',
          currentBalance: 3,
        },
      })
    );
  });

  it('debe abrir MinStockAlertDialogComponent y actualizar el registro en memoria', () => {
    const updated: InventoryStockItem = {
      ...activeLowStockItem,
      minStockAlert: 2,
      isLowStock: false,
    };
    dialogSpy.open.and.returnValue({ afterClosed: () => of(updated) } as MatDialogRef<any>);
    const mutatedSpy = jasmine.createSpy('mutatedSpy');
    component.stockMutated.subscribe(mutatedSpy);

    component.onOpenMinStockAlert(activeLowStockItem);

    expect(dialogSpy.open).toHaveBeenCalledWith(
      MinStockAlertDialogComponent,
      jasmine.objectContaining({ data: { stockItem: activeLowStockItem } })
    );
    expect(component.items()[0].minStockAlert).toBe(2);
    expect(mutatedSpy).toHaveBeenCalled();
  });

  it('debe abrir ProductConsolidatedStockDialogComponent al solicitar stock consolidado', () => {
    component.onOpenConsolidatedStock(activeLowStockItem);

    expect(dialogSpy.open).toHaveBeenCalledWith(
      ProductConsolidatedStockDialogComponent,
      jasmine.objectContaining({
        data: {
          productId: 'prod-1',
          productName: 'Laptop Pro',
          productSku: 'SKU-001',
        },
      })
    );
  });
});
