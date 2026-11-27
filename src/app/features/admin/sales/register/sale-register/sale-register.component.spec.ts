import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';

import { SaleRegisterComponent } from './sale-register.component';
import { AuthState } from '../../../../../core/auth/auth.state';
import { SalesService } from '../../../../../core/services/sales/sales.service';
import { OrdersService } from '../../../../../core/services/orders/orders.service';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import { ProductsService } from '../../../../../core/services/products/products.service';
import { InventoryMovementsService } from '../../../../../core/services/inventory-movements/inventory-movements.service';
import { Warehouse } from '../../../../../core/models/warehouse.models';
import { SalesChannel } from '../../../../../core/models/sales-channel.models';
import { ProductListResponse } from '../../../../../core/models/product.models';
import {
  InventoryStockItem,
  InventoryStockListResponse,
} from '../../../../../core/models/inventory-movement.models';
import { SaleCustomerOption, SaleDetail } from '../../../../../core/models/sale.models';
import { OrderDetail } from '../../../../../core/models/order.models';
import { QuoteCreateDialogComponent } from '../../../orders/dialogs/quote-create-dialog/quote-create-dialog.component';

describe('SaleRegisterComponent', () => {
  let component: SaleRegisterComponent;
  let fixture: ComponentFixture<SaleRegisterComponent>;
  let salesServiceSpy: jasmine.SpyObj<SalesService>;
  let ordersServiceSpy: jasmine.SpyObj<OrdersService>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let inventoryMovementsServiceSpy: jasmine.SpyObj<InventoryMovementsService>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;

  const mockActiveCustomers: SaleCustomerOption[] = [
    {
      id: 'cust-1',
      fullName: 'María Fernández',
      entityTypeName: 'natural',
      documentTypeCode: 'DNI',
      documentNumber: '0801-1995-12345',
      email: 'maria@example.com',
      phone: '+504 9999-1111',
    },
  ];

  const mockAuthState = {
    fullName: signal('Carlos Méndez'),
    userEmail: signal('carlos@jdinversiones.hn'),
  };

  const mockWarehouses: Warehouse[] = [
    {
      id: 'wh-sps',
      name: 'Sucursal San Pedro Sula',
      address: 'SPS',
      isMain: false,
      statusId: 'ws-1',
      statusCode: 'active',
      statusName: 'Activo',
      productsWithStockCount: 1,
      totalUnitsAvailable: 5,
      totalUnitsReserved: 0,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
    {
      id: 'wh-main',
      name: 'Bodega Central',
      address: 'Tegucigalpa',
      isMain: true,
      statusId: 'ws-1',
      statusCode: 'active',
      statusName: 'Activo',
      productsWithStockCount: 2,
      totalUnitsAvailable: 18,
      totalUnitsReserved: 0,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
  ];

  const mockChannels: SalesChannel[] = [
    { id: 'ch-wa', name: 'WhatsApp', code: 'whatsapp', isActive: true, isSystem: true },
    { id: 'ch-store', name: 'Tienda Física', code: 'store', isActive: true, isSystem: true },
    { id: 'ch-ig', name: 'Instagram', code: 'instagram', isActive: true, isSystem: true },
  ];

  const mockProductsResponse: ProductListResponse = {
    items: [
      {
        id: 'prod-1',
        sku: 'SNY-TV55',
        name: 'Smart TV Sony 55"',
        slug: 'smart-tv-sony-55',
        price: 18500,
        costPrice: 14000,
        isFeatured: true,
        statusId: 'ps-1',
        statusCode: 'active',
        categoryId: 'cat-1',
        categoryName: 'Televisores',
        brandId: 'br-1',
        brandName: 'Sony',
        primaryImageUrl: null,
        createdAt: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z',
      },
      {
        id: 'prod-2',
        sku: 'APP-IP15',
        name: 'iPhone 15 Pro',
        slug: 'iphone-15-pro',
        price: 32000,
        costPrice: 26000,
        isFeatured: false,
        statusId: 'ps-1',
        statusCode: 'active',
        categoryId: 'cat-2',
        categoryName: 'Celulares',
        brandId: 'br-2',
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

  const mainWarehouseStock: InventoryStockItem[] = [
    {
      lotId: 'lot-1a',
      lotNumber: 'LOT-2026-001',
      productId: 'prod-1',
      productSku: 'SNY-TV55',
      productName: 'Smart TV Sony 55"',
      warehouseId: 'wh-main',
      warehouseName: 'Bodega Central',
      warehouseStatusCode: 'active',
      costPrice: 13800,
      manufacturingDate: '2026-08-10',
      quantityAvailable: 4,
      quantityReserved: 0,
      minStockAlert: 2,
      isLowStock: false,
      updatedAt: '2026-09-01T10:00:00Z',
    },
    {
      lotId: 'lot-1b',
      lotNumber: 'LOT-2026-002',
      productId: 'prod-1',
      productSku: 'SNY-TV55',
      productName: 'Smart TV Sony 55"',
      warehouseId: 'wh-main',
      warehouseName: 'Bodega Central',
      warehouseStatusCode: 'active',
      costPrice: 14200,
      manufacturingDate: '2026-09-15',
      quantityAvailable: 6,
      quantityReserved: 0,
      minStockAlert: 2,
      isLowStock: false,
      updatedAt: '2026-10-01T10:00:00Z',
    },
    {
      lotId: 'lot-2a',
      lotNumber: 'LOT-IP-01',
      productId: 'prod-2',
      productSku: 'APP-IP15',
      productName: 'iPhone 15 Pro',
      warehouseId: 'wh-main',
      warehouseName: 'Bodega Central',
      warehouseStatusCode: 'active',
      costPrice: 25500,
      manufacturingDate: '2026-09-20',
      quantityAvailable: 8,
      quantityReserved: 0,
      minStockAlert: 2,
      isLowStock: false,
      updatedAt: '2026-10-05T10:00:00Z',
    },
  ];

  const spsWarehouseStock: InventoryStockItem[] = [
    {
      lotId: 'lot-sps-2',
      lotNumber: 'LOT-IP-SPS',
      productId: 'prod-2',
      productSku: 'APP-IP15',
      productName: 'iPhone 15 Pro',
      warehouseId: 'wh-sps',
      warehouseName: 'Sucursal San Pedro Sula',
      warehouseStatusCode: 'active',
      costPrice: 26000,
      manufacturingDate: '2026-10-01',
      quantityAvailable: 5,
      quantityReserved: 0,
      minStockAlert: 1,
      isLowStock: false,
      updatedAt: '2026-10-10T10:00:00Z',
    },
  ];

  const mockCreatedSale: SaleDetail = {
    id: 'sale-uuid-1',
    saleNumber: 'VTA-2026-00001',
    channelId: 'ch-store',
    channelName: 'Tienda Física',
    channelCode: 'store',
    warehouseId: 'wh-main',
    warehouseName: 'Bodega Central',
    customerId: null,
    sellerId: 'user-1',
    sellerName: 'Carlos Méndez',
    saleDate: '2026-11-21T16:30:00.000Z',
    subtotal: 37000,
    discount: 500,
    total: 36500,
    statusId: 'ss-1',
    statusCode: 'registered',
    statusName: 'Registrada',
    observations: 'Pago en efectivo',
    cancellationReason: null,
    cancelledAt: null,
    createdAt: '2026-11-21T16:30:00.000Z',
    updatedAt: '2026-11-21T16:30:00.000Z',
    items: [
      {
        id: 'item-1',
        productId: 'prod-1',
        productSku: 'SNY-TV55',
        productName: 'Smart TV Sony 55"',
        lotId: 'lot-1a',
        lotNumber: 'LOT-2026-001',
        quantity: 2,
        unitPrice: 18500,
        unitCost: 13800,
        subtotal: 37000,
      },
    ],
  };

  function makeStockResponse(items: InventoryStockItem[]): InventoryStockListResponse {
    return {
      items,
      total: items.length,
      page: 1,
      limit: 100,
      totalPages: 1,
    };
  }

  function setup(opts?: {
    warehouses?: Warehouse[];
    channels?: SalesChannel[];
    stockByWarehouse?: Record<string, InventoryStockItem[]>;
    fromOrderId?: string;
    orderForPrefill?: OrderDetail;
  }): void {
    salesServiceSpy = jasmine.createSpyObj('SalesService', [
      'getChannels',
      'create',
      'getActiveCustomers',
      'getActivePaymentMethods',
      'downloadQuotePdf',
      'triggerFileDownload',
    ]);
    ordersServiceSpy = jasmine.createSpyObj('OrdersService', ['getById', 'createQuote']);
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', ['listActive']);
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['list']);
    inventoryMovementsServiceSpy = jasmine.createSpyObj('InventoryMovementsService', ['listStock']);
    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    warehousesServiceSpy.listActive.and.returnValue(of(opts?.warehouses ?? mockWarehouses));
    salesServiceSpy.getChannels.and.returnValue(of(opts?.channels ?? mockChannels));
    salesServiceSpy.getActiveCustomers.and.returnValue(of(mockActiveCustomers));
    salesServiceSpy.getActivePaymentMethods.and.returnValue(
      of([{ id: 'pm-1', name: 'Transferencia', instructions: null }])
    );
    productsServiceSpy.list.and.returnValue(of(mockProductsResponse));

    const stockMap = opts?.stockByWarehouse ?? {
      'wh-main': mainWarehouseStock,
      'wh-sps': spsWarehouseStock,
    };
    inventoryMovementsServiceSpy.listStock.and.callFake((query) => {
      const rows = query?.warehouseId ? (stockMap[query.warehouseId] ?? []) : [];
      return of(makeStockResponse(rows));
    });
    salesServiceSpy.create.and.returnValue(of(mockCreatedSale));

    if (opts?.orderForPrefill) {
      ordersServiceSpy.getById.and.returnValue(of(opts.orderForPrefill));
    }

    const providers: any[] = [
      provideZonelessChangeDetection(),
      provideRouter([]),
      { provide: AuthState, useValue: mockAuthState },
      { provide: SalesService, useValue: salesServiceSpy },
      { provide: OrdersService, useValue: ordersServiceSpy },
      { provide: WarehousesService, useValue: warehousesServiceSpy },
      { provide: ProductsService, useValue: productsServiceSpy },
      { provide: InventoryMovementsService, useValue: inventoryMovementsServiceSpy },
      { provide: MatDialog, useValue: dialogSpy },
      { provide: MatSnackBar, useValue: snackBarSpy },
    ];

    if (opts?.fromOrderId) {
      providers.push({
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            queryParams: { fromOrderId: opts.fromOrderId },
            queryParamMap: convertToParamMap({ fromOrderId: opts.fromOrderId }),
          },
        },
      });
    }

    TestBed.configureTestingModule({
      imports: [SaleRegisterComponent],
      providers,
    });

    fixture = TestBed.createComponent(SaleRegisterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('debe cargar catálogos, auto-seleccionar almacén principal, canal "store", fecha local, vendedor y selector de clientes', () => {
    setup();

    expect(warehousesServiceSpy.listActive).toHaveBeenCalledTimes(1);
    expect(salesServiceSpy.getChannels).toHaveBeenCalledWith(true);
    expect(salesServiceSpy.getActiveCustomers).toHaveBeenCalled();
    expect(productsServiceSpy.list).toHaveBeenCalledWith({
      page: 1,
      limit: 100,
      statusCode: 'active',
    });
    expect(inventoryMovementsServiceSpy.listStock).toHaveBeenCalledWith({
      warehouseId: 'wh-main',
      page: 1,
      limit: 100,
    });

    expect(component.form.controls.warehouseId.value).toBe('wh-main');
    expect(component.form.controls.channelId.value).toBe('ch-store');
    expect(component.form.controls.customerId.value).toBeNull();
    expect(component.form.controls.saleDate.value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(component.sellerFullName()).toBe('Carlos Méndez');

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Carlos Méndez');
    expect(el.querySelector('[data-testid="select-customer"]')).toBeTruthy();
    expect(el.textContent).toContain('Consumidor Final');
    // Verifica que existan productos agrupados con stock del almacén principal (prod-1: 4+6=10, prod-2: 8)
    expect(component.warehouseProducts().length).toBe(2);
    expect(component.warehouseProductMap().get('prod-1')?.availableStock).toBe(10);
  });

  it('debe mostrar canales con identidad visual y permitir cambiar el canal seleccionado', () => {
    setup();

    const el = fixture.nativeElement as HTMLElement;
    const storeBtn = el.querySelector<HTMLButtonElement>('[data-channel-code="store"]');
    const waBtn = el.querySelector<HTMLButtonElement>('[data-channel-code="whatsapp"]');

    expect(storeBtn?.getAttribute('aria-checked')).toBe('true');
    expect(waBtn?.getAttribute('aria-checked')).toBe('false');

    waBtn?.click();
    fixture.detectChanges();

    expect(component.form.controls.channelId.value).toBe('ch-wa');
    expect(waBtn?.getAttribute('aria-checked')).toBe('true');
  });

  it('debe refrescar stock al cambiar de almacén, restablecer lote a FIFO y limpiar productos sin stock en el nuevo almacén', () => {
    setup();

    // Seleccionar prod-1 (solo existe en wh-main) con lote específico y prod-2 (existe en ambos)
    component.onProductSelected(0, 'prod-1');
    component.form.controls.items.at(0).controls.productId.setValue('prod-1');
    component.onLotSelected(0, 'lot-1a');

    component.addItem();
    component.form.controls.items.at(1).controls.productId.setValue('prod-2');
    component.onProductSelected(1, 'prod-2');
    component.onLotSelected(1, 'lot-2a');
    fixture.detectChanges();

    // Cambiar a wh-sps
    component.onWarehouseChange('wh-sps');
    fixture.detectChanges();

    expect(inventoryMovementsServiceSpy.listStock).toHaveBeenCalledWith({
      warehouseId: 'wh-sps',
      page: 1,
      limit: 100,
    });
    // prod-1 no tiene stock en wh-sps -> se limpia
    expect(component.itemsArray.at(0).controls.productId.value).toBe('');
    expect(component.itemsArray.at(0).controls.lotId.value).toBeNull();
    // prod-2 sí tiene stock en wh-sps -> se mantiene producto, pero lotId vuelve a FIFO (null)
    expect(component.itemsArray.at(1).controls.productId.value).toBe('prod-2');
    expect(component.itemsArray.at(1).controls.lotId.value).toBeNull();
    expect(component.infoNotice()).toContain('PEPS/FIFO');
  });

  it('debe prellenar unitPrice desde product.price, calcular subtotales en vivo y permitir editar precio unitario', () => {
    setup();

    const row = component.itemsArray.at(0);
    row.controls.productId.setValue('prod-1');
    component.onProductSelected(0, 'prod-1');
    row.controls.quantity.setValue(2);
    fixture.detectChanges();

    expect(row.controls.unitPrice.value).toBe(18500);
    expect(component.subtotal()).toBe(37000);
    expect(component.totalAmount()).toBe(37000);

    // Editar precio unitario para descuento por línea
    row.controls.unitPrice.setValue(18000);
    fixture.detectChanges();

    expect(component.subtotal()).toBe(36000);
    expect(component.lineStatuses()[0].subtotal).toBe(36000);
  });

  it('debe validar stock en vivo tanto en modo FIFO automático como al elegir un lote específico', () => {
    setup();

    const row = component.itemsArray.at(0);
    row.controls.productId.setValue('prod-1');
    component.onProductSelected(0, 'prod-1');

    // En FIFO automático prod-1 tiene 4 + 6 = 10 disponibles en wh-main
    row.controls.quantity.setValue(10);
    fixture.detectChanges();
    expect(component.hasStockConflict()).toBeFalse();
    expect(component.canSubmitForm()).toBeTrue();

    // Superar stock total en almacén (11 > 10)
    row.controls.quantity.setValue(11);
    fixture.detectChanges();
    expect(component.hasStockConflict()).toBeTrue();
    expect(component.lineStatuses()[0].stockErrorMessage).toContain('disponible: 10');
    expect(component.canSubmitForm()).toBeFalse();

    // Seleccionar lote específico lot-1a (disponible: 4) con cantidad 5 -> debe fallar
    row.controls.quantity.setValue(5);
    component.onLotSelected(0, 'lot-1a');
    fixture.detectChanges();
    expect(component.hasStockConflict()).toBeTrue();
    expect(component.lineStatuses()[0].stockErrorMessage).toContain('LOT-2026-001');
    expect(component.canSubmitForm()).toBeFalse();

    // Reducir a 4 -> válido
    row.controls.quantity.setValue(4);
    fixture.detectChanges();
    expect(component.hasStockConflict()).toBeFalse();
    expect(component.canSubmitForm()).toBeTrue();
  });

  it('debe validar stock acumulado cuando dos líneas solicitan el mismo producto', () => {
    setup();

    const row0 = component.itemsArray.at(0);
    row0.controls.productId.setValue('prod-1');
    component.onProductSelected(0, 'prod-1');
    row0.controls.quantity.setValue(6);

    component.addItem();
    const row1 = component.itemsArray.at(1);
    row1.controls.productId.setValue('prod-1');
    component.onProductSelected(1, 'prod-1');
    row1.controls.quantity.setValue(5);
    fixture.detectChanges();

    // 6 + 5 = 11 > 10 disponibles en wh-main
    expect(component.hasStockConflict()).toBeTrue();
    expect(component.canSubmitForm()).toBeFalse();

    row1.controls.quantity.setValue(4);
    fixture.detectChanges();
    expect(component.hasStockConflict()).toBeFalse();
    expect(component.canSubmitForm()).toBeTrue();
  });

  it('debe bloquear el envío si el descuento global supera el subtotal y rechazar cantidades no enteras', () => {
    setup();

    const row = component.itemsArray.at(0);
    row.controls.productId.setValue('prod-1');
    component.onProductSelected(0, 'prod-1');
    row.controls.quantity.setValue(1);
    component.form.controls.discount.setValue(20000);
    fixture.detectChanges();

    expect(component.discountExceedsSubtotal()).toBeTrue();
    expect(component.canSubmitForm()).toBeFalse();

    component.form.controls.discount.setValue(500);
    fixture.detectChanges();
    expect(component.discountExceedsSubtotal()).toBeFalse();
    expect(component.totalAmount()).toBe(18000);
    expect(component.canSubmitForm()).toBeTrue();

    // Cantidad decimal inválida
    row.controls.quantity.setValue(1.5);
    fixture.detectChanges();
    expect(row.controls.quantity.errors?.['integer']).toBeTrue();
    expect(component.canSubmitForm()).toBeFalse();
  });

  it('debe enviar POST /sales, mostrar snackbar y renderizar tarjeta de confirmación con desglose FIFO', () => {
    setup();

    const row = component.itemsArray.at(0);
    row.controls.productId.setValue('prod-1');
    component.onProductSelected(0, 'prod-1');
    row.controls.quantity.setValue(2);
    component.form.controls.discount.setValue(500);
    component.form.controls.observations.setValue('Pago en efectivo');
    fixture.detectChanges();

    component.onSubmit();
    fixture.detectChanges();

    expect(salesServiceSpy.create).toHaveBeenCalledTimes(1);
    const payload = salesServiceSpy.create.calls.mostRecent().args[0];
    expect(payload.warehouseId).toBe('wh-main');
    expect(payload.channelId).toBe('ch-store');
    expect(payload.discount).toBe(500);
    expect(payload.observations).toBe('Pago en efectivo');
    expect(payload.saleDate).toBeDefined();
    expect(payload.items).toEqual([
      {
        productId: 'prod-1',
        quantity: 2,
        unitPrice: 18500,
        lotId: null,
      },
    ]);

    expect(snackBarSpy.open).toHaveBeenCalledWith(
      'Venta VTA-2026-00001 registrada exitosamente.',
      'Cerrar',
      jasmine.any(Object)
    );

    const el = fixture.nativeElement as HTMLElement;
    const card = el.querySelector('[data-testid="sale-confirmation-card"]');
    expect(card).toBeTruthy();
    expect(card?.textContent).toContain('VTA-2026-00001');
    expect(card?.textContent).toContain('LOT-2026-001');
    expect(card?.textContent).toContain('13,800.00');
    expect(card?.textContent).toContain('Registrar otra venta');
    expect(card?.textContent).toContain('Ir al Historial');

    // Clic en "Registrar otra venta" reinicia el formulario y oculta confirmación
    const newBtn = el.querySelector<HTMLButtonElement>('[data-testid="btn-register-another"]');
    newBtn?.click();
    fixture.detectChanges();

    expect(component.completedSale()).toBeNull();
    expect(component.itemsArray.length).toBe(1);
    expect(component.itemsArray.at(0).controls.productId.value).toBe('');
    expect(component.form.controls.discount.value).toBe(0);
  });

  it('debe mostrar mensaje de error HTTP cuando POST /sales falla', () => {
    setup();
    salesServiceSpy.create.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'Stock insuficiente para el lote seleccionado.' },
          })
      )
    );

    const row = component.itemsArray.at(0);
    row.controls.productId.setValue('prod-1');
    component.onProductSelected(0, 'prod-1');
    row.controls.quantity.setValue(1);
    fixture.detectChanges();

    component.onSubmit();
    fixture.detectChanges();

    expect(component.isSubmitting()).toBeFalse();
    expect(component.completedSale()).toBeNull();
    expect(component.errorMessage()).toBe('Stock insuficiente para el lote seleccionado.');
  });

  it('debe mostrar alerta preventiva si no existen almacenes activos', () => {
    setup({ warehouses: [] });

    expect(component.hasActiveWarehouses()).toBeFalse();
    expect(component.canSubmitForm()).toBeFalse();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('No existen almacenes activos disponibles');
  });

  it('debe restaurar el formulario al invocar resetForm()', () => {
    setup();

    const row = component.itemsArray.at(0);
    row.controls.productId.setValue('prod-1');
    component.onProductSelected(0, 'prod-1');
    component.addItem();
    component.form.controls.discount.setValue(100);
    component.form.controls.observations.setValue('Nota temporal');
    fixture.detectChanges();

    expect(component.isDirty()).toBeTrue();

    component.resetForm();
    fixture.detectChanges();

    expect(component.itemsArray.length).toBe(1);
    expect(component.itemsArray.at(0).controls.productId.value).toBe('');
    expect(component.form.controls.warehouseId.value).toBe('wh-main');
    expect(component.form.controls.channelId.value).toBe('ch-store');
    expect(component.form.controls.discount.value).toBe(0);
    expect(component.form.controls.observations.value).toBe('');
  });

  describe('Fase 7: Selector de clientes, Cotizaciones PDF y precarga ?fromOrderId', () => {
    it('debe enviar customerId en POST /sales y recargar opciones ante 409 CUSTOMER_BLOCKED', () => {
      setup();

      component.onCustomerSelected('cust-1');
      const row = component.itemsArray.at(0);
      row.controls.productId.setValue('prod-1');
      component.onProductSelected(0, 'prod-1');
      row.controls.quantity.setValue(1);
      fixture.detectChanges();

      expect(component.selectedCustomer()?.fullName).toBe('María Fernández');

      salesServiceSpy.create.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { message: 'El cliente se encuentra bloqueado (CUSTOMER_BLOCKED)' },
            })
        )
      );

      component.onSubmit();
      fixture.detectChanges();

      expect(salesServiceSpy.create).toHaveBeenCalledWith(
        jasmine.objectContaining({ customerId: 'cust-1' })
      );
      expect(component.errorMessage()).toContain('bloqueado');
      expect(component.form.controls.customerId.value).toBeNull();
      expect(salesServiceSpy.getActiveCustomers).toHaveBeenCalledTimes(2);
    });

    it('debe mostrar el nombre del cliente en la tarjeta de confirmación post-venta', () => {
      setup();
      salesServiceSpy.create.and.returnValue(
        of({ ...mockCreatedSale, customerId: 'cust-1', customerName: 'María Fernández' })
      );

      component.onCustomerSelected('cust-1');
      const row = component.itemsArray.at(0);
      row.controls.productId.setValue('prod-1');
      component.onProductSelected(0, 'prod-1');
      component.onSubmit();
      fixture.detectChanges();

      const card = fixture.nativeElement.querySelector('[data-testid="sale-confirmation-card"]');
      expect(card?.textContent).toContain('María Fernández');
    });

    it('debe abrir QuoteCreateDialogComponent en modo confirm y mostrar banner de cotización creada', () => {
      setup();
      const mockQuote = {
        id: 'quote-1',
        orderNumber: 'COT-20261122-0009',
        statusCode: 'quote',
        total: 18500,
        validUntil: '2026-11-29',
      } as OrderDetail;

      dialogSpy.open.and.returnValue({
        afterClosed: () => of({ order: mockQuote, pdfDownloaded: true }),
      } as any);

      component.onCustomerSelected('cust-1');
      const row = component.itemsArray.at(0);
      row.controls.productId.setValue('prod-1');
      component.onProductSelected(0, 'prod-1');
      fixture.detectChanges();

      expect(component.canCreateQuote()).toBeTrue();
      component.onCreateQuote();
      fixture.detectChanges();

      expect(dialogSpy.open).toHaveBeenCalledWith(
        QuoteCreateDialogComponent,
        jasmine.objectContaining({
          data: jasmine.objectContaining({
            mode: 'confirm',
            customerId: 'cust-1',
            customerName: 'María Fernández',
          }),
        })
      );
      expect(component.createdQuote()?.orderNumber).toBe('COT-20261122-0009');
      const banner = fixture.nativeElement.querySelector('[data-testid="quote-confirmation-banner"]');
      expect(banner?.textContent).toContain('COT-20261122-0009');
    });

    it('debe precargar cliente, observaciones y líneas disponibles al recibir ?fromOrderId=', () => {
      const mockOrder = {
        id: 'ord-prefill-1',
        orderNumber: 'ORD-20261122-0042',
        customerId: 'cust-1',
        customerName: 'María Fernández',
        statusCode: 'confirmed',
        discount: 250,
        notes: 'Entregar en recepción',
        items: [
          {
            id: 'oi-1',
            productId: 'prod-1',
            productSku: 'SNY-TV55',
            productName: 'Smart TV Sony 55"',
            quantity: 2,
            unitPrice: 18000,
            subtotal: 36000,
            stockAvailable: 10,
            hasStockIssue: false,
          },
        ],
      } as OrderDetail;

      setup({ fromOrderId: 'ord-prefill-1', orderForPrefill: mockOrder });

      expect(ordersServiceSpy.getById).toHaveBeenCalledWith('ord-prefill-1');
      expect(component.form.controls.customerId.value).toBe('cust-1');
      expect(component.form.controls.observations.value).toContain('ORD-20261122-0042');
      expect(component.form.controls.discount.value).toBe(250);
      expect(component.itemsArray.length).toBe(1);
      expect(component.itemsArray.at(0).controls.productId.value).toBe('prod-1');
      expect(component.itemsArray.at(0).controls.quantity.value).toBe(2);
      expect(component.itemsArray.at(0).controls.unitPrice.value).toBe(18000);
    });
  });
});
