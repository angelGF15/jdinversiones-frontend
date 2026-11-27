import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError, Subject } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import { LotsListComponent } from './lots-list.component';
import { LotsService } from '../../../../../core/services/lots/lots.service';
import { ProductsService } from '../../../../../core/services/products/products.service';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import { AuthState } from '../../../../../core/auth/auth.state';
import { Lot, LotListResponse } from '../../../../../core/models/lot.models';
import { ProductListResponse } from '../../../../../core/models/product.models';
import { WarehouseListResponse } from '../../../../../core/models/warehouse.models';

describe('LotsListComponent', () => {
  let component: LotsListComponent;
  let fixture: ComponentFixture<LotsListComponent>;
  let lotsServiceSpy: jasmine.SpyObj<LotsService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let queryParamsSubject: Subject<Record<string, string>>;

  const mockLots: Lot[] = [
    {
      id: 'lot-1',
      lotNumber: 'LOT-2026-001',
      productId: 'prod-1',
      productSku: 'LAP-MBP16',
      productName: 'MacBook Pro 16 M3',
      costPrice: 52000,
      manufacturingDate: '2026-10-01',
      totalQuantityAvailable: 15,
      totalQuantityReserved: 2,
      warehousesCount: 2,
      movementsCount: 3,
      hasMovements: true,
      createdAt: '2026-10-10T12:00:00Z',
    },
    {
      id: 'lot-2',
      lotNumber: 'LOT-2026-002',
      productId: 'prod-2',
      productSku: 'MON-LG27',
      productName: 'Monitor LG 27"',
      costPrice: 7500,
      manufacturingDate: null,
      totalQuantityAvailable: 0,
      totalQuantityReserved: 0,
      warehousesCount: 0,
      movementsCount: 0,
      hasMovements: false,
      createdAt: '2026-10-12T12:00:00Z',
    },
  ];

  const mockLotListResponse: LotListResponse = {
    items: mockLots,
    total: 2,
    page: 1,
    limit: 20,
    totalPages: 1,
  };

  const mockProductsResponse: ProductListResponse = {
    items: [
      {
        id: 'prod-1',
        sku: 'LAP-MBP16',
        name: 'MacBook Pro 16 M3',
        slug: 'macbook-pro-16-m3',
        price: 68500,
        costPrice: 52000,
        isFeatured: true,
        statusId: 'st-1',
        statusCode: 'active',
        categoryId: 'cat-1',
        categoryName: 'Laptops',
        brandId: 'b-1',
        brandName: 'Apple',
        primaryImageUrl: null,
        createdAt: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z',
      },
    ],
    total: 1,
    page: 1,
    limit: 100,
    totalPages: 1,
  };

  const mockWarehousesResponse: WarehouseListResponse = {
    items: [
      {
        id: 'wh-1',
        name: 'Bodega Central',
        address: 'Tegucigalpa',
        isMain: true,
        statusId: 'ws-1',
        statusCode: 'active',
        statusName: 'Activo',
        productsWithStockCount: 1,
        totalUnitsAvailable: 15,
        totalUnitsReserved: 2,
        createdAt: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z',
      },
    ],
    total: 1,
    page: 1,
    limit: 100,
    totalPages: 1,
  };

  beforeEach(async () => {
    queryParamsSubject = new Subject<Record<string, string>>();

    lotsServiceSpy = jasmine.createSpyObj('LotsService', ['list']);
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['list']);
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', ['list']);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);

    (authStateSpy as any).profile = signal({
      userId: 'user-1',
      permissions: ['INVENTORY_LOTS_VIEW', 'INVENTORY_LOTS_CREATE', 'INVENTORY_LOTS_EDIT', 'INVENTORY_VIEW'],
    });

    lotsServiceSpy.list.and.returnValue(of(mockLotListResponse));
    productsServiceSpy.list.and.returnValue(of(mockProductsResponse));
    warehousesServiceSpy.list.and.returnValue(of(mockWarehousesResponse));
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    await TestBed.configureTestingModule({
      imports: [LotsListComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: LotsService, useValue: lotsServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: WarehousesService, useValue: warehousesServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParams: {} },
            queryParams: queryParamsSubject.asObservable(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LotsListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe cargar el listado de lotes y los catálogos de filtros al inicializar', () => {
    expect(lotsServiceSpy.list).toHaveBeenCalledWith({ page: 1, limit: 20 });
    expect(productsServiceSpy.list).toHaveBeenCalledWith({ page: 1, limit: 100 });
    expect(warehousesServiceSpy.list).toHaveBeenCalledWith({ page: 1, limit: 100 });
    expect(component.items().length).toBe(2);
    expect(component.total()).toBe(2);
  });

  it('debe renderizar el candado de costo bloqueado solo en lotes con hasMovements === true', () => {
    const html = fixture.nativeElement as HTMLElement;
    const lockIcons = Array.from(html.querySelectorAll('.mat-icon')).filter(
      (el) => el.textContent?.trim() === 'lock'
    );
    expect(lockIcons.length).toBe(1);
  });

  it('debe formatear fechas YYYY-MM-DD sin desfase de zona horaria', () => {
    expect(component.formatDateOnly('2026-10-01')).toBe('01/10/2026');
    expect(component.formatDateOnly(null)).toBe('—');
  });

  it('debe normalizar hasStock=false a null y actualizar queryState al cambiar filtros', () => {
    component.onFilterChange({
      search: 'LOT-2026',
      productId: 'prod-1',
      warehouseId: 'wh-1',
      hasStock: true,
    });
    fixture.detectChanges();

    expect(lotsServiceSpy.list).toHaveBeenCalledWith(
      jasmine.objectContaining({
        search: 'LOT-2026',
        productId: 'prod-1',
        warehouseId: 'wh-1',
        hasStock: true,
        page: 1,
      })
    );
    expect(component.isWarehouseFiltered()).toBeTrue();

    component.onFilterChange({ hasStock: false });
    fixture.detectChanges();
    expect(component.queryState.state().hasStock).toBeUndefined();
  });

  it('debe mostrar banner de error cuando falla LotsService.list y permitir reintentar', () => {
    lotsServiceSpy.list.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Fallo de red' } }))
    );

    component.retry();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Fallo de red');

    lotsServiceSpy.list.and.returnValue(of(mockLotListResponse));
    component.retry();
    fixture.detectChanges();

    expect(component.errorMessage()).toBeNull();
    expect(component.items().length).toBe(2);
  });

  it('debe ocultar acciones protegidas por RBAC cuando AuthState niega permisos', () => {
    authStateSpy.hasPermission.and.returnValue(false);
    // Recreate fixture with false permissions to verify *hasPermission effect on mount
    const noPermFixture = TestBed.createComponent(LotsListComponent);
    noPermFixture.detectChanges();

    const html = noPermFixture.nativeElement as HTMLElement;
    const createLink = html.querySelector('a[href="/admin/inventory/lots/new"]');
    const editLinks = html.querySelectorAll('a[href$="/edit"]');
    expect(createLink).toBeNull();
    expect(editLinks.length).toBe(0);
  });
});
