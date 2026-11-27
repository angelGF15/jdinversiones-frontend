import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID, provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, Subject } from 'rxjs';

import { KardexTableTabComponent } from './kardex-table-tab.component';
import { InventoryMovementsService } from '../../../../../../core/services/inventory-movements/inventory-movements.service';
import { WarehousesService } from '../../../../../../core/services/warehouses/warehouses.service';
import { ProductsService } from '../../../../../../core/services/products/products.service';
import { LotsService } from '../../../../../../core/services/lots/lots.service';
import { AuthState } from '../../../../../../core/auth/auth.state';
import {
  InventoryMovement,
  InventoryMovementListResponse,
} from '../../../../../../core/models/inventory-movement.models';
import {
  MovementCreateDialogComponent,
  MovementDetailDialogComponent,
} from '../../dialogs';

describe('KardexTableTabComponent', () => {
  let component: KardexTableTabComponent;
  let fixture: ComponentFixture<KardexTableTabComponent>;
  let movementsServiceSpy: jasmine.SpyObj<InventoryMovementsService>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let lotsServiceSpy: jasmine.SpyObj<LotsService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let queryParamsSubject: Subject<any>;

  const mockMovement: InventoryMovement = {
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
    quantity: 12,
    balanceBefore: 0,
    balanceAfter: 12,
    signedDelta: 12,
    reason: 'Ingreso inicial de lote',
    referenceId: 'lot-1',
    referenceType: 'lot_initial',
    userId: 'usr-1',
    userFullName: 'Carlos Ruiz',
    userEmail: 'carlos@jdinversiones.com',
    createdAt: '2026-03-01T10:15:00Z',
  };

  const mockResponse: InventoryMovementListResponse = {
    items: [mockMovement],
    total: 1,
    page: 1,
    limit: 20,
    totalPages: 1,
  };

  function setup(platformId: string = 'browser'): void {
    queryParamsSubject = new Subject<any>();

    movementsServiceSpy = jasmine.createSpyObj('InventoryMovementsService', [
      'list',
      'listTypes',
      'export',
    ]);
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', ['list']);
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['list']);
    lotsServiceSpy = jasmine.createSpyObj('LotsService', ['list', 'listByProduct']);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).profile = signal({
      userId: 'admin-1',
      permissions: ['INVENTORY_VIEW', 'INVENTORY_CREATE', 'INVENTORY_EXPORT'],
    });
    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    movementsServiceSpy.list.and.returnValue(of(mockResponse));
    movementsServiceSpy.listTypes.and.returnValue(
      of([
        { id: 'mt-1', name: 'Entrada' },
        { id: 'mt-2', name: 'Salida' },
        { id: 'mt-3', name: 'Ajuste' },
      ])
    );
    movementsServiceSpy.export.and.returnValue(
      of({
        blob: new Blob(['csv-data'], { type: 'text/csv' }),
        filename: 'kardex-2026.csv',
      })
    );
    warehousesServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );
    productsServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );
    lotsServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );
    lotsServiceSpy.listByProduct.and.returnValue(of([]));
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    TestBed.configureTestingModule({
      imports: [KardexTableTabComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: platformId },
        { provide: InventoryMovementsService, useValue: movementsServiceSpy },
        { provide: WarehousesService, useValue: warehousesServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: LotsService, useValue: lotsServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParams: { tab: 'kardex' } },
            queryParams: queryParamsSubject.asObservable(),
          },
        },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    });

    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

    fixture = TestBed.createComponent(KardexTableTabComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe cargar el Kardex inicial y renderizar signedDelta positivo y badge de Ingreso inicial', () => {
    setup();

    expect(movementsServiceSpy.list).toHaveBeenCalled();
    expect(component.items().length).toBe(1);

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('LOT-2026-01');
    expect(text).toContain('+12');
    expect(text).toContain('Ingreso inicial');
    expect(text).toContain('Carlos Ruiz');
  });

  it('debe sincronizar dateFrom y dateTo en queryState al cambiar el rango de fechas', () => {
    setup();
    component.onDateRangeChange({ dateFrom: '2026-03-01', dateTo: '2026-03-31' });
    fixture.detectChanges();

    expect(component.dateFrom()).toBe('2026-03-01');
    expect(component.dateTo()).toBe('2026-03-31');
  });

  it('debe abrir MovementDetailDialogComponent al hacer clic en una fila', () => {
    setup();
    component.onOpenDetail(mockMovement);

    expect(dialogSpy.open).toHaveBeenCalledWith(
      MovementDetailDialogComponent,
      jasmine.objectContaining({
        data: { movementId: 'mov-1', movement: mockMovement },
      })
    );
  });

  it('debe abrir MovementCreateDialogComponent y recargar al confirmar creación', () => {
    setup();
    const afterClosedRef = { afterClosed: () => of(mockMovement) } as MatDialogRef<any>;
    dialogSpy.open.and.returnValue(afterClosedRef);
    const createdSpy = jasmine.createSpy('createdSpy');
    component.movementCreated.subscribe(createdSpy);

    component.onOpenCreateDialog();

    expect(dialogSpy.open).toHaveBeenCalledWith(
      MovementCreateDialogComponent,
      jasmine.any(Object)
    );
    expect(createdSpy).toHaveBeenCalledWith(mockMovement);
  });

  it('debe exportar a Excel/CSV y disparar descarga solo en plataforma browser', () => {
    setup('browser');
    const downloadSpy = spyOn(component, 'triggerFileDownload').and.callThrough();
    const createUrlSpy = spyOn(window.URL, 'createObjectURL').and.returnValue('blob:mock');
    const revokeUrlSpy = spyOn(window.URL, 'revokeObjectURL');

    component.onExport('csv');

    expect(movementsServiceSpy.export).toHaveBeenCalledWith(jasmine.any(Object), 'csv');
    expect(downloadSpy).toHaveBeenCalled();
    expect(createUrlSpy).toHaveBeenCalled();
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock');
    expect(snackBarSpy.open).toHaveBeenCalled();
  });

  it('debe omitir URL.createObjectURL cuando se ejecuta en SSR (server)', () => {
    setup('server');
    const createUrlSpy = spyOn(window.URL, 'createObjectURL');

    component.triggerFileDownload(new Blob(['test']), 'kardex.xlsx');

    expect(createUrlSpy).not.toHaveBeenCalled();
  });
});
