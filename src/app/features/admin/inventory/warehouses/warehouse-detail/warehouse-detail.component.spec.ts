import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError, BehaviorSubject } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import { WarehouseDetailComponent } from './warehouse-detail.component';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import { AuthState } from '../../../../../core/auth/auth.state';
import { Warehouse } from '../../../../../core/models/warehouse.models';

describe('WarehouseDetailComponent', () => {
  let component: WarehouseDetailComponent;
  let fixture: ComponentFixture<WarehouseDetailComponent>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let paramMapSubject: BehaviorSubject<any>;

  const mockWarehouse: Warehouse = {
    id: 'wh-1',
    name: 'Bodega Central',
    address: 'Blvd. Suyapa',
    isMain: false,
    statusId: 'st-1',
    statusCode: 'active',
    statusName: 'Activo',
    productsWithStockCount: 3,
    totalUnitsAvailable: 23,
    totalUnitsReserved: 2,
    inventory: [
      {
        lotId: 'lot-1',
        lotNumber: 'LOT-001',
        productId: 'prod-1',
        productSku: 'SKU-IPH',
        productName: 'iPhone 16',
        costPrice: 25000,
        manufacturingDate: '2026-01-10',
        quantityAvailable: 20,
        quantityReserved: 2,
        minStockAlert: 5,
        isLowStock: false,
        updatedAt: '2026-10-15T12:00:00Z',
      },
      {
        lotId: 'lot-2',
        lotNumber: 'LOT-002',
        productId: 'prod-2',
        productSku: 'SKU-AIR',
        productName: 'AirPods Pro',
        costPrice: 5000,
        manufacturingDate: null,
        quantityAvailable: 3,
        quantityReserved: 0,
        minStockAlert: 5,
        isLowStock: true,
        updatedAt: '2026-10-15T12:00:00Z',
      },
      {
        lotId: 'lot-3',
        lotNumber: 'LOT-003',
        productId: 'prod-3',
        productSku: 'SKU-MAC',
        productName: 'MacBook Air',
        costPrice: 30000,
        manufacturingDate: null,
        quantityAvailable: 0,
        quantityReserved: 0,
        minStockAlert: 2,
        isLowStock: true,
        updatedAt: '2026-10-15T12:00:00Z',
      },
    ],
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-15T12:00:00Z',
  };

  beforeEach(() => {
    paramMapSubject = new BehaviorSubject(convertToParamMap({ id: 'wh-1' }));
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', ['getById', 'setMain']);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).profile = signal({
      userId: 'admin-1',
      entityId: 'e-1',
      firstName: 'Admin',
      lastName: 'JD',
      email: 'admin@jdinversiones.com',
      roles: ['admin'],
      permissions: ['WAREHOUSE_VIEW', 'WAREHOUSE_EDIT', 'INVENTORY_LOTS_VIEW', 'INVENTORY_VIEW'],
    });
    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    warehousesServiceSpy.getById.and.returnValue(of(mockWarehouse));
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    TestBed.configureTestingModule({
      imports: [WarehouseDetailComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: WarehousesService, useValue: warehousesServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        { provide: ActivatedRoute, useValue: { paramMap: paramMapSubject.asObservable() } },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    });

    fixture = TestBed.createComponent(WarehouseDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    paramMapSubject.complete();
  });

  it('debe cargar el almacén por :id y calcular lowStockCount', () => {
    expect(warehousesServiceSpy.getById).toHaveBeenCalledWith('wh-1');
    expect(component.warehouse()?.name).toBe('Bodega Central');
    expect(component.inventoryItems().length).toBe(3);
    expect(component.lowStockCount()).toBe(2);
  });

  it('debe filtrar inventory[] localmente por texto y por solo stock bajo', () => {
    expect(component.filteredInventory().length).toBe(3);

    component.localSearch.set('AirPods');
    expect(component.filteredInventory().length).toBe(1);
    expect(component.filteredInventory()[0].lotNumber).toBe('LOT-002');

    component.localSearch.set('');
    component.lowStockOnly.set(true);
    expect(component.filteredInventory().length).toBe(2);
    expect(component.filteredInventory().map((i) => i.lotId)).toEqual(['lot-2', 'lot-3']);
  });

  it('debe renderizar los enlaces cruzados a Lotes y Kardex con queryParam warehouseId', () => {
    const html = fixture.nativeElement.innerHTML;
    expect(html).toContain('Ver Lotes de este Almacén');
    expect(html).toContain('Ver Kardex de este Almacén');
    expect(html).toContain('warehouseId=wh-1');
  });

  it('debe mostrar estado 404 cuando el almacén no existe', () => {
    warehousesServiceSpy.getById.and.returnValue(
      throwError(
        () => new HttpErrorResponse({ status: 404, error: { message: 'Almacén no encontrado' } })
      )
    );

    component.loadWarehouse('missing-id');
    fixture.detectChanges();

    expect(component.isNotFound()).toBeTrue();
    expect(component.errorMessage()).toBe('Almacén no encontrado');
    expect(fixture.nativeElement.textContent).toContain('Almacén no encontrado');
  });

  it('debe designar principal desde el detalle y recargar ficha', () => {
    const confirmRef = { afterClosed: () => of(true) } as MatDialogRef<unknown>;
    dialogSpy.open.and.returnValue(confirmRef);
    warehousesServiceSpy.setMain.and.returnValue(of({ ...mockWarehouse, isMain: true }));

    component.onSetMain();

    expect(warehousesServiceSpy.setMain).toHaveBeenCalledWith('wh-1');
    expect(warehousesServiceSpy.getById).toHaveBeenCalledTimes(2);
  });
});
