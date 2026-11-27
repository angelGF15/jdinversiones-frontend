import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError, Subject } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import { WarehousesListComponent } from './warehouses-list.component';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import { AuthState } from '../../../../../core/auth/auth.state';
import {
  Warehouse,
  WarehouseStatus,
  WarehouseListResponse,
} from '../../../../../core/models/warehouse.models';
import { ConfirmDialogComponent } from '../../../../../shared/components';
import {
  WarehouseFormDialogComponent,
  WarehouseStatusDialogComponent,
} from '../dialogs';

describe('WarehousesListComponent', () => {
  let component: WarehousesListComponent;
  let fixture: ComponentFixture<WarehousesListComponent>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let queryParamsSubject: Subject<Record<string, string>>;

  const mockStatuses: WarehouseStatus[] = [
    { id: 'st-1', code: 'active', name: 'Activo' },
    { id: 'st-2', code: 'maintenance', name: 'Mantenimiento' },
    { id: 'st-3', code: 'inactive', name: 'Inactivo' },
    { id: 'st-4', code: 'closed', name: 'Cerrado' },
  ];

  const mockWarehouses: Warehouse[] = [
    {
      id: 'wh-1',
      name: 'Bodega Central',
      address: 'Blvd. Suyapa',
      isMain: true,
      statusId: 'st-1',
      statusCode: 'active',
      statusName: 'Activo',
      productsWithStockCount: 8,
      totalUnitsAvailable: 120,
      totalUnitsReserved: 5,
      createdAt: '2026-10-01T10:00:00Z',
      updatedAt: '2026-10-15T10:00:00Z',
    },
    {
      id: 'wh-2',
      name: 'Sucursal Norte',
      address: null,
      isMain: false,
      statusId: 'st-1',
      statusCode: 'active',
      statusName: 'Activo',
      productsWithStockCount: 0,
      totalUnitsAvailable: 0,
      totalUnitsReserved: 0,
      createdAt: '2026-10-05T10:00:00Z',
      updatedAt: '2026-10-15T10:00:00Z',
    },
  ];

  const mockResponse: WarehouseListResponse = {
    items: mockWarehouses,
    total: 2,
    page: 1,
    limit: 20,
    totalPages: 1,
  };

  beforeEach(() => {
    queryParamsSubject = new Subject<Record<string, string>>();
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', [
      'list',
      'listStatuses',
      'setMain',
      'setStatus',
      'remove',
    ]);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).profile = signal({
      userId: 'admin-1',
      entityId: 'entity-1',
      firstName: 'Admin',
      lastName: 'JD',
      email: 'admin@jdinversiones.com',
      roles: ['admin'],
      permissions: ['WAREHOUSE_VIEW', 'WAREHOUSE_CREATE', 'WAREHOUSE_EDIT', 'WAREHOUSE_DELETE'],
    });

    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    warehousesServiceSpy.list.and.returnValue(of(mockResponse));
    warehousesServiceSpy.listStatuses.and.returnValue(of(mockStatuses));
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    TestBed.configureTestingModule({
      imports: [WarehousesListComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: WarehousesService, useValue: warehousesServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParams: {} },
            queryParams: queryParamsSubject.asObservable(),
          },
        },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    });

    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

    fixture = TestBed.createComponent(WarehousesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    queryParamsSubject.complete();
    component.queryState.destroy();
  });

  it('debe cargar el listado inicial, estados y calcular KPIs computados', () => {
    expect(component).toBeTruthy();
    expect(warehousesServiceSpy.listStatuses).toHaveBeenCalled();
    expect(warehousesServiceSpy.list).toHaveBeenCalled();
    expect(component.items().length).toBe(2);
    expect(component.mainWarehouse()?.id).toBe('wh-1');
    expect(component.totalUnitsAvailable()).toBe(120);
    expect(component.totalUnitsReserved()).toBe(5);
  });

  it('debe ocultar el botón Nuevo Almacén cuando el usuario carece de WAREHOUSE_CREATE', () => {
    authStateSpy.hasPermission.and.callFake((perm: string) => perm === 'WAREHOUSE_VIEW');
    const localFixture = TestBed.createComponent(WarehousesListComponent);
    localFixture.detectChanges();

    const createBtn = localFixture.nativeElement.querySelector('header button');
    expect(createBtn).toBeNull();
    localFixture.componentInstance.queryState.destroy();
  });

  it('debe actualizar filtros normalizando isMain=false a null en onFilterChange()', () => {
    spyOn(component.queryState, 'updateFilters');

    component.onFilterChange({ search: 'Central', statusCode: 'active', isMain: true });
    expect(component.queryState.updateFilters).toHaveBeenCalledWith({
      search: 'Central',
      statusCode: 'active',
      isMain: true,
    });

    component.onFilterChange({ isMain: false });
    expect(component.queryState.updateFilters).toHaveBeenCalledWith({ isMain: null });
  });

  it('debe manejar error al cargar el listado y permitir retry()', () => {
    warehousesServiceSpy.list.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Error de red' } }))
    );

    component.retry();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Error de red');
    expect(component.isLoading()).toBeFalse();
  });

  it('debe abrir WarehouseFormDialogComponent al crear y recargar al guardar', async () => {
    const dialogRefSpy = { afterClosed: () => of(mockWarehouses[1]) } as MatDialogRef<unknown>;
    dialogSpy.open.and.returnValue(dialogRefSpy);
    const listCallsBefore = warehousesServiceSpy.list.calls.count();

    component.onNewWarehouse();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(dialogSpy.open).toHaveBeenCalledWith(
      WarehouseFormDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({ mode: 'create', isFirstWarehouse: false }),
      })
    );
    expect(warehousesServiceSpy.list.calls.count()).toBe(listCallsBefore + 1);
  });

  it('debe designar almacén principal tras confirmación y recargar lista', () => {
    const dialogRefSpy = { afterClosed: () => of(true) } as MatDialogRef<ConfirmDialogComponent>;
    dialogSpy.open.and.returnValue(dialogRefSpy);
    warehousesServiceSpy.setMain.and.returnValue(of({ ...mockWarehouses[1], isMain: true }));

    component.onSetMain(mockWarehouses[1]);

    expect(warehousesServiceSpy.setMain).toHaveBeenCalledWith('wh-2');
    expect(snackBarSpy.open).toHaveBeenCalledWith(
      jasmine.stringContaining('almacén principal'),
      'Cerrar',
      jasmine.any(Object)
    );
  });

  it('no debe permitir designar principal un almacén inactivo o ya principal', () => {
    component.onSetMain(mockWarehouses[0]);
    component.onSetMain({ ...mockWarehouses[1], statusCode: 'inactive' });
    expect(dialogSpy.open).not.toHaveBeenCalled();
  });

  it('debe abrir WarehouseStatusDialogComponent solo para almacenes no principales', () => {
    const updated = { ...mockWarehouses[1], statusCode: 'maintenance' as const };
    const dialogRefSpy = { afterClosed: () => of(updated) } as MatDialogRef<unknown>;
    dialogSpy.open.and.returnValue(dialogRefSpy);

    component.onChangeStatus(mockWarehouses[0]);
    expect(dialogSpy.open).not.toHaveBeenCalled();

    component.onChangeStatus(mockWarehouses[1]);
    expect(dialogSpy.open).toHaveBeenCalledWith(
      WarehouseStatusDialogComponent,
      jasmine.objectContaining({ data: jasmine.objectContaining({ warehouse: mockWarehouses[1] }) })
    );
    expect(component.items().find((w) => w.id === 'wh-2')?.statusCode).toBe('maintenance');
  });

  it('debe capturar 409 al eliminar almacén con historial y ofrecer cambiar a Cerrado', () => {
    const confirmRef = { afterClosed: () => of(true) } as MatDialogRef<ConfirmDialogComponent>;
    const statusRef = {
      afterClosed: () => of({ ...mockWarehouses[1], statusCode: 'closed' as const }),
    } as MatDialogRef<unknown>;

    dialogSpy.open.and.returnValues(confirmRef, confirmRef, statusRef);
    warehousesServiceSpy.remove.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'El almacén tiene movimientos históricos asociados' },
          })
      )
    );

    component.onDeleteWarehouse(mockWarehouses[1]);

    expect(warehousesServiceSpy.remove).toHaveBeenCalledWith('wh-2');
    expect(dialogSpy.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({
          title: 'No se puede eliminar el almacén',
          confirmText: 'Cambiar estado a Cerrado',
        }),
      })
    );
    expect(dialogSpy.open).toHaveBeenCalledWith(
      WarehouseStatusDialogComponent,
      jasmine.any(Object)
    );
  });

  it('debe actualizar página y tamaño de página', () => {
    spyOn(component.queryState, 'setPage');
    spyOn(component.queryState, 'setSize');

    component.onPageChange(3);
    component.onPageSizeChange(50);

    expect(component.queryState.setPage).toHaveBeenCalledWith(3);
    expect(component.queryState.setSize).toHaveBeenCalledWith(50);
  });
});
