import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID, provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, Subject } from 'rxjs';

import { MovementsPageComponent } from './movements-page.component';
import { InventoryMovementsService } from '../../../../../core/services/inventory-movements/inventory-movements.service';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import { ProductsService } from '../../../../../core/services/products/products.service';
import { LotsService } from '../../../../../core/services/lots/lots.service';
import { AuthState } from '../../../../../core/auth/auth.state';
import { MovementCreateDialogComponent } from '../dialogs';

describe('MovementsPageComponent', () => {
  let component: MovementsPageComponent;
  let fixture: ComponentFixture<MovementsPageComponent>;
  let movementsServiceSpy: jasmine.SpyObj<InventoryMovementsService>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let lotsServiceSpy: jasmine.SpyObj<LotsService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;
  let navigateSpy: jasmine.Spy;
  let queryParamsSubject: Subject<any>;

  function setup(options: {
    initialQueryParams?: Record<string, unknown>;
    permissions?: string[];
    platformId?: string;
  } = {}): void {
    const perms = options.permissions ?? [
      'INVENTORY_VIEW',
      'INVENTORY_CREATE',
      'INVENTORY_EDIT',
      'INVENTORY_EXPORT',
    ];
    queryParamsSubject = new Subject<any>();

    movementsServiceSpy = jasmine.createSpyObj('InventoryMovementsService', [
      'list',
      'listTypes',
      'listStock',
      'export',
    ]);
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', ['list']);
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['list']);
    lotsServiceSpy = jasmine.createSpyObj('LotsService', ['list', 'listByProduct']);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).profile = signal({ userId: 'admin-1', permissions: perms });
    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    authStateSpy.hasPermission.and.callFake((perm: string) => perms.includes(perm));
    authStateSpy.hasAnyPermission.and.callFake((list: string[]) =>
      list.some((p) => perms.includes(p))
    );

    movementsServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 20, totalPages: 1 })
    );
    movementsServiceSpy.listTypes.and.returnValue(of([]));
    movementsServiceSpy.listStock.and.returnValue(
      of({ items: [], total: 3, page: 1, limit: 1, totalPages: 3 })
    );
    movementsServiceSpy.export.and.returnValue(
      of({
        blob: new Blob(['xlsx-bytes']),
        filename: 'kardex-inventario-2026-03-01.xlsx',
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

    TestBed.configureTestingModule({
      imports: [MovementsPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: options.platformId ?? 'browser' },
        { provide: InventoryMovementsService, useValue: movementsServiceSpy },
        { provide: WarehousesService, useValue: warehousesServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: LotsService, useValue: lotsServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParams: options.initialQueryParams ?? {} },
            queryParams: queryParamsSubject.asObservable(),
          },
        },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    });

    router = TestBed.inject(Router);
    navigateSpy = spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

    fixture = TestBed.createComponent(MovementsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe iniciar en la pestaña "kardex" por defecto y cargar el contador de stock bajo', () => {
    setup();

    expect(component.activeTab()).toBe('kardex');
    expect(component.lowStockCount()).toBe(3);
    expect(fixture.nativeElement.querySelector('#panel-kardex')).toBeTruthy();
  });

  it('debe sincronizar el cambio de pestaña con ?tab=stock en la URL', () => {
    setup();

    component.selectTab('stock');
    fixture.detectChanges();

    expect(component.activeTab()).toBe('stock');
    expect(navigateSpy).toHaveBeenCalledWith(
      [],
      jasmine.objectContaining({
        queryParams: jasmine.objectContaining({ tab: 'stock', page: 1 }),
        queryParamsHandling: 'merge',
        replaceUrl: true,
      })
    );
    expect(fixture.nativeElement.querySelector('#panel-stock')).toBeTruthy();
  });

  it('debe abrir MovementCreateDialogComponent al pulsar Registrar Movimiento / Ajuste', () => {
    setup();
    dialogSpy.open.and.returnValue({ afterClosed: () => of(null) } as MatDialogRef<any>);

    component.onOpenCreateDialog();

    expect(dialogSpy.open).toHaveBeenCalledWith(
      MovementCreateDialogComponent,
      jasmine.any(Object)
    );
  });

  it('debe ocultar botones de creación y exportación cuando el usuario carece de INVENTORY_CREATE e INVENTORY_EXPORT', () => {
    setup({ permissions: ['INVENTORY_VIEW'] });

    const text = fixture.nativeElement.textContent as string;
    expect(text).not.toContain('Registrar Movimiento / Ajuste');
    expect(text).not.toContain('Exportar');
  });

  it('debe delegar exportación Excel al tab de Kardex y respetar protección SSR', () => {
    setup({ platformId: 'server' });
    const createUrlSpy = spyOn(window.URL, 'createObjectURL');

    component.onExport('xlsx');
    expect(movementsServiceSpy.export).toHaveBeenCalledWith(jasmine.any(Object), 'xlsx');
    expect(createUrlSpy).not.toHaveBeenCalled();
  });
});
