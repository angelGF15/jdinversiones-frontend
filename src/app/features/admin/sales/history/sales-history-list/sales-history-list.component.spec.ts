import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject, of } from 'rxjs';

import { SalesHistoryListComponent } from './sales-history-list.component';
import { SalesService } from '../../../../../core/services/sales/sales.service';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import { ProductsService } from '../../../../../core/services/products/products.service';
import { AuthState } from '../../../../../core/auth/auth.state';
import { Sale, SaleListResponse, SaleStatus } from '../../../../../core/models/sale.models';
import { SalesChannel } from '../../../../../core/models/sales-channel.models';
import {
  SaleDetailDialogComponent,
  SaleEditDialogComponent,
  SaleVoidDialogComponent,
} from '../dialogs';

describe('SalesHistoryListComponent', () => {
  let component: SalesHistoryListComponent;
  let fixture: ComponentFixture<SalesHistoryListComponent>;
  let salesServiceSpy: jasmine.SpyObj<SalesService>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let queryParamsSubject: Subject<Record<string, string>>;

  const mockChannels: SalesChannel[] = [
    { id: 'ch-1', name: 'Tienda Física', code: 'store', isActive: true },
    { id: 'ch-2', name: 'WhatsApp', code: 'whatsapp', isActive: true },
  ];

  const mockStatuses: SaleStatus[] = [
    { id: 'st-1', code: 'registered', name: 'Registrada' },
    { id: 'st-2', code: 'voided', name: 'Anulada' },
  ];

  const mockSales: Sale[] = [
    {
      id: 'sale-1',
      saleNumber: 'VTA-20261121-0001',
      channelId: 'ch-2',
      channelName: 'WhatsApp',
      channelCode: 'whatsapp',
      warehouseId: 'wh-1',
      warehouseName: 'Bodega Central',
      customerId: null,
      sellerId: 'u-1',
      sellerName: 'Carlos Admin',
      saleDate: '2026-11-21T15:00:00.000Z',
      subtotal: 2500,
      discount: 100,
      total: 2400,
      statusId: 'st-1',
      statusCode: 'registered',
      statusName: 'Registrada',
      observations: null,
      itemsCount: 1,
      totalUnits: 2,
      cancellationReason: null,
      cancelledAt: null,
      createdAt: '2026-11-21T15:00:00.000Z',
      updatedAt: '2026-11-21T15:00:00.000Z',
    },
    {
      id: 'sale-2',
      saleNumber: 'VTA-20261121-0002',
      channelId: 'ch-1',
      channelName: 'Tienda Física',
      channelCode: 'store',
      warehouseId: 'wh-1',
      warehouseName: 'Bodega Central',
      customerId: null,
      sellerId: 'u-1',
      sellerName: 'Carlos Admin',
      saleDate: '2026-11-21T16:00:00.000Z',
      subtotal: 1000,
      discount: 0,
      total: 1000,
      statusId: 'st-2',
      statusCode: 'voided',
      statusName: 'Anulada',
      observations: null,
      itemsCount: 1,
      totalUnits: 1,
      cancellationReason: 'Cliente canceló',
      cancelledAt: '2026-11-21T16:30:00.000Z',
      createdAt: '2026-11-21T16:00:00.000Z',
      updatedAt: '2026-11-21T16:30:00.000Z',
    },
  ];

  const mockResponse: SaleListResponse = {
    items: mockSales,
    total: 2,
    page: 1,
    limit: 20,
    totalPages: 1,
  };

  beforeEach(() => {
    queryParamsSubject = new Subject<Record<string, string>>();
    salesServiceSpy = jasmine.createSpyObj('SalesService', [
      'list',
      'getChannels',
      'listStatuses',
      'exportSales',
      'triggerFileDownload',
    ]);
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', ['list']);
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['list']);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).profile = signal({
      userId: 'u-1',
      entityId: 'e-1',
      firstName: 'Carlos',
      lastName: 'Admin',
      email: 'carlos@jdinversiones.com',
      roles: ['admin'],
      permissions: ['SALES_VIEW', 'SALES_CREATE', 'SALES_EDIT', 'SALES_DELETE', 'SALES_EXPORT'],
    });
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);

    salesServiceSpy.list.and.returnValue(of(mockResponse));
    salesServiceSpy.getChannels.and.returnValue(of(mockChannels));
    salesServiceSpy.listStatuses.and.returnValue(of(mockStatuses));
    warehousesServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );
    productsServiceSpy.list.and.returnValue(
      of({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })
    );

    TestBed.configureTestingModule({
      imports: [SalesHistoryListComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: SalesService, useValue: salesServiceSpy },
        { provide: WarehousesService, useValue: warehousesServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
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

    fixture = TestBed.createComponent(SalesHistoryListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe cargar el historial y calcular KPIs de registradas y anuladas', () => {
    expect(salesServiceSpy.list).toHaveBeenCalled();
    expect(salesServiceSpy.getChannels).toHaveBeenCalled();
    expect(component.items().length).toBe(2);
    expect(component.registeredPageCount()).toBe(1);
    expect(component.voidedPageCount()).toBe(1);
    expect(component.registeredPageTotal()).toBe(2400);
  });

  it('debe actualizar filtros de rango de fechas en queryState', () => {
    component.onDateRangeChange({ dateFrom: '2026-11-01', dateTo: '2026-11-30' });
    expect(component.dateFrom()).toBe('2026-11-01');
    expect(component.dateTo()).toBe('2026-11-30');
  });

  it('debe abrir SaleDetailDialogComponent al consultar detalle', () => {
    component.onOpenDetail(mockSales[0]);
    expect(dialogSpy.open).toHaveBeenCalledWith(
      SaleDetailDialogComponent,
      jasmine.objectContaining({
        data: { saleId: 'sale-1', sale: mockSales[0] },
      })
    );
  });

  it('debe abrir SaleEditDialogComponent y SaleVoidDialogComponent solo para ventas registradas', () => {
    dialogSpy.open.and.returnValue({ afterClosed: () => of(null) } as any);

    component.onEditSale(mockSales[1]);
    component.onVoidSale(mockSales[1]);
    expect(dialogSpy.open).not.toHaveBeenCalled();

    component.onEditSale(mockSales[0]);
    expect(dialogSpy.open).toHaveBeenCalledWith(
      SaleEditDialogComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({ sale: mockSales[0] }),
      })
    );

    component.onVoidSale(mockSales[0]);
    expect(dialogSpy.open).toHaveBeenCalledWith(
      SaleVoidDialogComponent,
      jasmine.objectContaining({
        data: { sale: mockSales[0] },
      })
    );
  });

  it('debe exportar Excel llamando exportSales() y triggerFileDownload()', () => {
    const mockBlob = new Blob(['xlsx'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    salesServiceSpy.exportSales.and.returnValue(
      of({ blob: mockBlob, filename: 'ventas-2026-11-21.xlsx' })
    );

    component.onExport('xlsx');

    expect(salesServiceSpy.exportSales).toHaveBeenCalled();
    expect(salesServiceSpy.triggerFileDownload).toHaveBeenCalledWith(
      mockBlob,
      'ventas-2026-11-21.xlsx'
    );
  });

  it('debe abrir SaleDetailDialogComponent automáticamente si llega ?saleId= en la URL', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [SalesHistoryListComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: SalesService, useValue: salesServiceSpy },
        { provide: WarehousesService, useValue: warehousesServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParams: { saleId: 'sale-deep-123' },
              queryParamMap: { get: (k: string) => (k === 'saleId' ? 'sale-deep-123' : null) },
            },
            queryParams: queryParamsSubject.asObservable(),
          },
        },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    });

    const deepFixture = TestBed.createComponent(SalesHistoryListComponent);
    deepFixture.detectChanges();

    expect(dialogSpy.open).toHaveBeenCalledWith(
      SaleDetailDialogComponent,
      jasmine.objectContaining({
        data: { saleId: 'sale-deep-123' },
      })
    );
  });
});
