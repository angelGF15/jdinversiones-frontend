import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { of } from 'rxjs';
import { LotDistributionEditorComponent } from './lot-distribution-editor.component';
import { WarehousesService } from '../../../../../../core/services/warehouses/warehouses.service';
import { Warehouse } from '../../../../../../core/models/warehouse.models';
import { LotDistributionInput } from '../../../../../../core/models/lot.models';

describe('LotDistributionEditorComponent', () => {
  let component: LotDistributionEditorComponent;
  let fixture: ComponentFixture<LotDistributionEditorComponent>;
  let warehousesServiceSpy: jasmine.SpyObj<WarehousesService>;

  const mockActiveWarehouses: Warehouse[] = [
    {
      id: 'wh-main',
      name: 'Bodega Central',
      address: 'Tegucigalpa',
      isMain: true,
      statusId: 'st-1',
      statusCode: 'active',
      statusName: 'Activo',
      productsWithStockCount: 3,
      totalUnitsAvailable: 50,
      totalUnitsReserved: 0,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
    {
      id: 'wh-sps',
      name: 'Sucursal SPS',
      address: 'San Pedro Sula',
      isMain: false,
      statusId: 'st-1',
      statusCode: 'active',
      statusName: 'Activo',
      productsWithStockCount: 1,
      totalUnitsAvailable: 20,
      totalUnitsReserved: 0,
      createdAt: '2026-10-02T00:00:00Z',
      updatedAt: '2026-10-02T00:00:00Z',
    },
    {
      id: 'wh-inactive',
      name: 'Bodega Cerrada',
      address: null,
      isMain: false,
      statusId: 'st-2',
      statusCode: 'inactive',
      statusName: 'Inactivo',
      productsWithStockCount: 0,
      totalUnitsAvailable: 0,
      totalUnitsReserved: 0,
      createdAt: '2026-10-03T00:00:00Z',
      updatedAt: '2026-10-03T00:00:00Z',
    },
  ];

  beforeEach(async () => {
    warehousesServiceSpy = jasmine.createSpyObj('WarehousesService', ['listActive']);
    warehousesServiceSpy.listActive.and.returnValue(
      of(mockActiveWarehouses.filter((w) => w.statusCode === 'active'))
    );

    await TestBed.configureTestingModule({
      imports: [LotDistributionEditorComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: WarehousesService, useValue: warehousesServiceSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LotDistributionEditorComponent);
    component = fixture.componentInstance;
  });

  it('debe cargar almacenes activos desde WarehousesService si no se proveen por input', () => {
    fixture.detectChanges();
    expect(warehousesServiceSpy.listActive).toHaveBeenCalled();
    expect(component.activeWarehouses().length).toBe(2);
    expect(component.mainActiveWarehouse()?.id).toBe('wh-main');
  });

  it('debe filtrar solo almacenes activos cuando se pasan por input warehouses', () => {
    fixture.componentRef.setInput('warehouses', mockActiveWarehouses);
    fixture.detectChanges();

    expect(warehousesServiceSpy.listActive).not.toHaveBeenCalled();
    expect(component.activeWarehouses().length).toBe(2);
    expect(component.activeWarehouses().some((w) => w.id === 'wh-inactive')).toBeFalse();
  });

  it('debe agregar fila con el almacén principal por defecto y luego sugerir el siguiente disponible', () => {
    fixture.componentRef.setInput('warehouses', mockActiveWarehouses);
    fixture.detectChanges();

    component.onAddRow();
    expect(component.rowsArray.length).toBe(1);
    expect(component.getRowGroup(0).controls.warehouseId.value).toBe('wh-main');
    expect(component.getRowGroup(0).controls.minStockAlert.value).toBe(5);

    component.onAddRow();
    expect(component.rowsArray.length).toBe(2);
    expect(component.getRowGroup(1).controls.warehouseId.value).toBe('wh-sps');
  });

  it('debe detectar almacenes duplicados y marcar validez como false', () => {
    fixture.componentRef.setInput('warehouses', mockActiveWarehouses);
    fixture.detectChanges();

    const validityEmissions: boolean[] = [];
    component.validityChange.subscribe((v) => validityEmissions.push(v));

    component.onAddRow();
    component.onAddRow();
    component.getRowGroup(1).controls.warehouseId.setValue('wh-main');

    expect(component.hasDuplicateWarehouses()).toBeTrue();
    expect(component.isWarehouseUsedInOtherRow('wh-main', 0)).toBeTrue();
    expect(component.isEditorValid()).toBeFalse();
    expect(validityEmissions[validityEmissions.length - 1]).toBeFalse();
  });

  it('debe calcular reactivamente totalUnits, totalValue y emitir distributionsChange al cambiar filas', () => {
    fixture.componentRef.setInput('warehouses', mockActiveWarehouses);
    fixture.componentRef.setInput('costPrice', 250);
    fixture.detectChanges();

    let lastPayload: LotDistributionInput[] = [];
    component.distributionsChange.subscribe((p) => (lastPayload = p));

    component.onAddRow('wh-main');
    component.getRowGroup(0).patchValue({ quantity: 10, minStockAlert: 3 });

    component.onAddRow('wh-sps');
    component.getRowGroup(1).patchValue({ quantity: 5, minStockAlert: 2 });

    expect(component.totalWarehouses()).toBe(2);
    expect(component.totalUnits()).toBe(15);
    expect(component.totalValue()).toBe(3750);
    expect(lastPayload).toEqual([
      { warehouseId: 'wh-main', quantity: 10, minStockAlert: 3 },
      { warehouseId: 'wh-sps', quantity: 5, minStockAlert: 2 },
    ]);
  });

  it('debe eliminar una fila y recalcular los totales', () => {
    fixture.componentRef.setInput('warehouses', mockActiveWarehouses);
    fixture.componentRef.setInput('costPrice', 100);
    fixture.detectChanges();

    component.onAddRow('wh-main');
    component.getRowGroup(0).patchValue({ quantity: 8 });
    component.onAddRow('wh-sps');
    component.getRowGroup(1).patchValue({ quantity: 4 });

    component.onRemoveRow(0);

    expect(component.rowsArray.length).toBe(1);
    expect(component.totalUnits()).toBe(4);
    expect(component.totalValue()).toBe(400);
  });
});
