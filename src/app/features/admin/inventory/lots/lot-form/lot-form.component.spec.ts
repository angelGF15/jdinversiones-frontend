import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';

import { LotFormComponent } from './lot-form.component';
import { LotsService } from '../../../../../core/services/lots/lots.service';
import { ProductsService } from '../../../../../core/services/products/products.service';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import { LotDetail } from '../../../../../core/models/lot.models';
import { ProductListResponse } from '../../../../../core/models/product.models';
import { Warehouse } from '../../../../../core/models/warehouse.models';

describe('LotFormComponent', () => {
  let component: LotFormComponent;
  let fixture: ComponentFixture<LotFormComponent>;
  let lotsServiceSpy: jasmine.SpyObj<LotsService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let router: Router;

  const mockActiveWarehouses: Warehouse[] = [
    {
      id: 'wh-main',
      name: 'Bodega Central',
      address: 'Tegucigalpa',
      isMain: true,
      statusId: 'ws-1',
      statusCode: 'active',
      statusName: 'Activo',
      productsWithStockCount: 2,
      totalUnitsAvailable: 50,
      totalUnitsReserved: 0,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
    {
      id: 'wh-sps',
      name: 'Sucursal SPS',
      address: 'SPS',
      isMain: false,
      statusId: 'ws-1',
      statusCode: 'active',
      statusName: 'Activo',
      productsWithStockCount: 1,
      totalUnitsAvailable: 20,
      totalUnitsReserved: 0,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
  ];

  const mockProductsResponse: ProductListResponse = {
    items: [
      {
        id: 'prod-1',
        sku: 'LAP-MBP16',
        name: 'MacBook Pro 16',
        slug: 'macbook-pro-16',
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
      {
        id: 'prod-disc',
        sku: 'OLD-001',
        name: 'Producto Descontinuado',
        slug: 'producto-descontinuado',
        price: 1000,
        costPrice: 500,
        isFeatured: false,
        statusId: 'st-4',
        statusCode: 'discontinued',
        categoryId: 'cat-1',
        categoryName: 'Laptops',
        brandId: 'b-1',
        brandName: 'Apple',
        primaryImageUrl: null,
        createdAt: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z',
      },
    ],
    total: 2,
    page: 1,
    limit: 100,
    totalPages: 1,
  };

  const mockLotWithMovements: LotDetail = {
    id: 'lot-1',
    lotNumber: 'LOT-2026-001',
    productId: 'prod-1',
    productSku: 'LAP-MBP16',
    productName: 'MacBook Pro 16',
    productPrice: 68500,
    costPrice: 52000,
    manufacturingDate: '2026-10-15',
    totalQuantityAvailable: 20,
    totalQuantityReserved: 0,
    warehousesCount: 1,
    movementsCount: 1,
    hasMovements: true,
    createdAt: '2026-10-16T10:00:00Z',
    stocks: [
      {
        warehouseId: 'wh-main',
        warehouseName: 'Bodega Central',
        warehouseStatusCode: 'active',
        warehouseStatusName: 'Activo',
        isMainWarehouse: true,
        quantityAvailable: 20,
        quantityReserved: 0,
        minStockAlert: 5,
        isLowStock: false,
        updatedAt: '2026-10-16T10:00:00Z',
      },
    ],
  };

  const setupTestBed = (opts: {
    idParam?: string | null;
    warehouses?: Warehouse[];
    lotDetail?: LotDetail;
  } = {}) => {
    lotsServiceSpy = jasmine.createSpyObj('LotsService', ['getById', 'create', 'update']);
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['list']);
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', ['listActive']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    productsServiceSpy.list.and.returnValue(of(mockProductsResponse));
    warehousesServiceSpy.listActive.and.returnValue(
      of(opts.warehouses ?? mockActiveWarehouses)
    );
    lotsServiceSpy.getById.and.returnValue(of(opts.lotDetail ?? mockLotWithMovements));

    const idVal = opts.idParam ?? null;
    const mockRoute = {
      snapshot: {
        paramMap: { get: (k: string) => (k === 'id' ? idVal : null) },
        params: idVal ? { id: idVal } : {},
      },
    };

    TestBed.configureTestingModule({
      imports: [LotFormComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: LotsService, useValue: lotsServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: WarehousesService, useValue: warehousesServiceSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: ActivatedRoute, useValue: mockRoute },
      ],
    });

    router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    fixture = TestBed.createComponent(LotFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  describe('Modo Creación (/admin/inventory/lots/new)', () => {
    it('debe excluir productos descontinuados y validar almacén principal activo', () => {
      setupTestBed();
      expect(component.isEditMode()).toBeFalse();
      expect(component.hasMainActiveWarehouse()).toBeTrue();
      expect(component.showMissingMainWarehouseBanner()).toBeFalse();
      expect(component.filteredProducts().length).toBe(1);
      expect(component.filteredProducts()[0].id).toBe('prod-1');
    });

    it('debe mostrar banner preventivo con enlace a /admin/inventory/warehouses si no hay almacén principal activo', () => {
      setupTestBed({
        warehouses: [mockActiveWarehouses[1]], // solo sucursal no principal
      });

      expect(component.hasMainActiveWarehouse()).toBeFalse();
      expect(component.showMissingMainWarehouseBanner()).toBeTrue();

      const html = fixture.nativeElement as HTMLElement;
      const alertBanner = html.querySelector('[role="alert"]');
      const whLink = alertBanner?.querySelector('a[href="/admin/inventory/warehouses"]');
      expect(alertBanner?.textContent).toContain('No existe un almacén principal activo');
      expect(whLink).not.toBeNull();
    });

    it('debe enviar CreateLotRequest con distribución multi-almacén y navegar al listado', () => {
      setupTestBed();
      lotsServiceSpy.create.and.returnValue(of(mockLotWithMovements));

      component.form.patchValue({
        productId: 'prod-1',
        lotNumber: 'LOT-2026-099',
        costPrice: 51000,
        manufacturingDate: '2026-10-10',
        initialReason: 'Compra inicial',
      });
      component.onDistributionsChange([
        { warehouseId: 'wh-main', quantity: 10, minStockAlert: 5 },
        { warehouseId: 'wh-sps', quantity: 5, minStockAlert: 3 },
      ]);

      component.onSubmit();

      expect(lotsServiceSpy.create).toHaveBeenCalledWith({
        productId: 'prod-1',
        lotNumber: 'LOT-2026-099',
        costPrice: 51000,
        manufacturingDate: '2026-10-10',
        initialReason: 'Compra inicial',
        distributions: [
          { warehouseId: 'wh-main', quantity: 10, minStockAlert: 5 },
          { warehouseId: 'wh-sps', quantity: 5, minStockAlert: 3 },
        ],
      });
      expect(router.navigate).toHaveBeenCalledWith(['/admin/inventory/lots']);
    });

    it('debe marcar serverConflict en lotNumber cuando el backend responde 409 LOT_NUMBER_DUPLICATED', () => {
      setupTestBed();
      lotsServiceSpy.create.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { message: 'Ya existe un lote registrado con el número "LOT-2026-001"' },
            })
        )
      );

      component.form.patchValue({
        productId: 'prod-1',
        lotNumber: 'LOT-2026-001',
        costPrice: 52000,
      });

      component.onSubmit();
      fixture.detectChanges();

      expect(component.form.controls.lotNumber.hasError('serverConflict')).toBeTrue();
      expect(component.errorMessage()).toContain('Ya existe un lote registrado');
    });
  });

  describe('Modo Edición (/admin/inventory/lots/:id/edit)', () => {
    it('debe deshabilitar costPrice cuando hasMovements === true y omitirlo del PATCH', () => {
      setupTestBed({ idParam: 'lot-1', lotDetail: mockLotWithMovements });
      lotsServiceSpy.update.and.returnValue(of(mockLotWithMovements));

      expect(component.isEditMode()).toBeTrue();
      expect(component.isCostLocked()).toBeTrue();
      expect(component.form.controls.costPrice.disabled).toBeTrue();

      component.form.controls.lotNumber.setValue('LOT-2026-001-REV');
      component.onSubmit();

      expect(lotsServiceSpy.update).toHaveBeenCalledWith('lot-1', {
        lotNumber: 'LOT-2026-001-REV',
      });
    });

    it('debe enviar manufacturingDate: null cuando se limpia una fecha existente', () => {
      setupTestBed({ idParam: 'lot-1', lotDetail: mockLotWithMovements });
      lotsServiceSpy.update.and.returnValue(
        of({ ...mockLotWithMovements, manufacturingDate: null })
      );

      component.clearManufacturingDate();
      component.onSubmit();

      expect(lotsServiceSpy.update).toHaveBeenCalledWith('lot-1', {
        lotNumber: 'LOT-2026-001',
        manufacturingDate: null,
      });
    });

    it('debe permitir editar costPrice cuando hasMovements === false y enviarlo si cambió', () => {
      const editableLot: LotDetail = {
        ...mockLotWithMovements,
        movementsCount: 0,
        hasMovements: false,
        stocks: [],
      };
      setupTestBed({ idParam: 'lot-1', lotDetail: editableLot });
      lotsServiceSpy.update.and.returnValue(of({ ...editableLot, costPrice: 49500 }));

      expect(component.isCostLocked()).toBeFalse();
      expect(component.form.controls.costPrice.enabled).toBeTrue();

      component.form.controls.costPrice.setValue(49500);
      component.onSubmit();

      expect(lotsServiceSpy.update).toHaveBeenCalledWith('lot-1', {
        lotNumber: 'LOT-2026-001',
        costPrice: 49500,
      });
    });
  });
});
