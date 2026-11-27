import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { LotDetailComponent } from './lot-detail.component';
import { LotsService } from '../../../../../core/services/lots/lots.service';
import { AuthState } from '../../../../../core/auth/auth.state';
import { LotDetail } from '../../../../../core/models/lot.models';

describe('LotDetailComponent', () => {
  let component: LotDetailComponent;
  let fixture: ComponentFixture<LotDetailComponent>;
  let lotsServiceSpy: jasmine.SpyObj<LotsService>;
  let authStateSpy: jasmine.SpyObj<AuthState>;

  const mockDetail: LotDetail = {
    id: 'lot-1',
    lotNumber: 'LOT-2026-001',
    productId: 'prod-1',
    productSku: 'LAP-MBP16',
    productName: 'MacBook Pro 16 M3',
    productPrice: 68500,
    costPrice: 50000,
    manufacturingDate: '2026-10-01',
    totalQuantityAvailable: 12,
    totalQuantityReserved: 2,
    warehousesCount: 2,
    movementsCount: 3,
    hasMovements: true,
    createdAt: '2026-10-05T10:00:00Z',
    stocks: [
      {
        warehouseId: 'wh-1',
        warehouseName: 'Bodega Central',
        warehouseStatusCode: 'active',
        warehouseStatusName: 'Activo',
        isMainWarehouse: true,
        quantityAvailable: 10,
        quantityReserved: 2,
        minStockAlert: 5,
        isLowStock: false,
        updatedAt: '2026-10-06T12:00:00Z',
      },
      {
        warehouseId: 'wh-2',
        warehouseName: 'Sucursal SPS',
        warehouseStatusCode: 'active',
        warehouseStatusName: 'Activo',
        isMainWarehouse: false,
        quantityAvailable: 2,
        quantityReserved: 0,
        minStockAlert: 5,
        isLowStock: true,
        updatedAt: '2026-10-06T14:00:00Z',
      },
    ],
  };

  beforeEach(async () => {
    lotsServiceSpy = jasmine.createSpyObj('LotsService', ['getById']);
    authStateSpy = jasmine.createSpyObj('AuthState', ['hasPermission', 'hasAnyPermission']);
    (authStateSpy as any).profile = signal({
      userId: 'user-1',
      permissions: ['INVENTORY_LOTS_VIEW', 'INVENTORY_LOTS_EDIT', 'INVENTORY_VIEW', 'WAREHOUSE_VIEW'],
    });

    lotsServiceSpy.getById.and.returnValue(of(mockDetail));
    authStateSpy.hasPermission.and.returnValue(true);
    authStateSpy.hasAnyPermission.and.returnValue(true);

    await TestBed.configureTestingModule({
      imports: [LotDetailComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: LotsService, useValue: lotsServiceSpy },
        { provide: AuthState, useValue: authStateSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: (k: string) => (k === 'id' ? 'lot-1' : null) },
              params: { id: 'lot-1' },
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LotDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe cargar el detalle del lote y calcular la valorización total y por almacén', () => {
    expect(lotsServiceSpy.getById).toHaveBeenCalledWith('lot-1');
    expect(component.lot()?.lotNumber).toBe('LOT-2026-001');
    expect(component.totalValuation()).toBe(600000); // 12 * 50000
    expect(component.getStockValuation(mockDetail.stocks[0])).toBe(500000);
    expect(component.getStockValuation(mockDetail.stocks[1])).toBe(100000);
  });

  it('debe renderizar badges de stock bajo, almacén principal y deep-links a Kardex y edición', () => {
    const html = fixture.nativeElement as HTMLElement;
    expect(html.textContent).toContain('Stock bajo');
    expect(html.textContent).toContain('Óptimo');
    expect(html.textContent).toContain('Principal');

    const editLink = html.querySelector('a[href="/admin/inventory/lots/lot-1/edit"]');
    const kardexLinks = html.querySelectorAll('a[href*="/admin/inventory/movements"]');
    const whLink = html.querySelector('a[href="/admin/inventory/warehouses/wh-1"]');

    expect(editLink).not.toBeNull();
    expect(kardexLinks.length).toBeGreaterThanOrEqual(1);
    expect(whLink).not.toBeNull();
  });

  it('debe mostrar mensaje de error cuando el lote no existe (404)', () => {
    lotsServiceSpy.getById.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'Not Found' } }))
    );

    component.loadDetail('lot-missing');
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('El lote solicitado no existe o no fue encontrado.');
  });
});
