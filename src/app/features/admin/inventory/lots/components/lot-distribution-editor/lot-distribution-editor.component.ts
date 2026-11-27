import {
  Component,
  OnInit,
  DestroyRef,
  inject,
  input,
  output,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { WarehousesService } from '../../../../../../core/services/warehouses/warehouses.service';
import { Warehouse } from '../../../../../../core/models/warehouse.models';
import { LotDistributionInput } from '../../../../../../core/models/lot.models';

export type LotDistributionRowForm = FormGroup<{
  warehouseId: FormControl<string>;
  quantity: FormControl<number>;
  minStockAlert: FormControl<number>;
}>;

interface DistributionRowSnapshot {
  warehouseId: string;
  quantity: number;
  minStockAlert: number;
  valid: boolean;
}

@Component({
  selector: 'app-lot-distribution-editor',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatTooltipModule],
  templateUrl: './lot-distribution-editor.component.html',
  styleUrls: ['./lot-distribution-editor.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LotDistributionEditorComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly warehousesService = inject(WarehousesService, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  /** Almacenes provistos por el formulario padre; si es null, consulta WarehousesService.listActive(). */
  public readonly warehouses = input<Warehouse[] | null>(null);

  /** Costo unitario del lote para calcular valorización en tiempo real. */
  public readonly costPrice = input<number | null>(0);

  /** Deshabilita la edición (por ej. mientras se envía o sin almacén principal activo). */
  public readonly disabled = input<boolean>(false);

  /** Emite la lista normalizada de distribuciones para POST /lots. */
  public readonly distributionsChange = output<LotDistributionInput[]>();

  /** Emite si todas las filas actuales son válidas y no existen almacenes duplicados. */
  public readonly validityChange = output<boolean>();

  // --- FormArray Reactivo ---
  public readonly rowsArray = new FormArray<LotDistributionRowForm>([]);

  // --- Signals de Estado ---
  private readonly fetchedWarehouses = signal<Warehouse[]>([]);
  public readonly isLoadingWarehouses = signal<boolean>(false);
  private readonly rowSnapshots = signal<DistributionRowSnapshot[]>([]);

  /** Catálogo efectivo de almacenes activos disponibles para distribuir. */
  public readonly activeWarehouses = computed<Warehouse[]>(() => {
    const provided = this.warehouses();
    const source = provided !== null ? provided : this.fetchedWarehouses();
    return source.filter((w) => w.statusCode === 'active');
  });

  /** Almacén principal activo (si existe). */
  public readonly mainActiveWarehouse = computed<Warehouse | null>(() => {
    return this.activeWarehouses().find((w) => w.isMain) ?? null;
  });

  /** Conjunto de IDs de almacén seleccionados actualmente. */
  public readonly selectedWarehouseIds = computed<Set<string>>(() => {
    return new Set(
      this.rowSnapshots()
        .map((r) => r.warehouseId)
        .filter((id) => !!id)
    );
  });

  /** Almacenes activos aún no asignados en ninguna fila. */
  public readonly unselectedWarehouses = computed<Warehouse[]>(() => {
    const selected = this.selectedWarehouseIds();
    return this.activeWarehouses().filter((w) => !selected.has(w.id));
  });

  /** Indica si existe algún almacén repetido entre filas. */
  public readonly hasDuplicateWarehouses = computed<boolean>(() => {
    const ids = this.rowSnapshots()
      .map((r) => r.warehouseId)
      .filter((id) => !!id);
    return new Set(ids).size !== ids.length;
  });

  /** Indica si todas las filas configuradas son válidas (0 filas también es válido). */
  public readonly isEditorValid = computed<boolean>(() => {
    const snapshots = this.rowSnapshots();
    if (snapshots.length === 0) return true;
    return !this.hasDuplicateWarehouses() && snapshots.every((s) => s.valid);
  });

  /** Total de almacenes asignados (filas actuales). */
  public readonly totalWarehouses = computed<number>(() => this.rowSnapshots().length);

  /** Total de unidades iniciales distribuidas. */
  public readonly totalUnits = computed<number>(() => {
    return this.rowSnapshots().reduce((sum, row) => {
      const qty = Number(row.quantity);
      return sum + (Number.isFinite(qty) && qty > 0 ? Math.trunc(qty) : 0);
    }, 0);
  });

  /** Valor total monetario de la remesa (totalUnits * costPrice). */
  public readonly totalValue = computed<number>(() => {
    const rawCost = Number(this.costPrice() ?? 0);
    const unitCost = Number.isFinite(rawCost) && rawCost > 0 ? rawCost : 0;
    return this.totalUnits() * unitCost;
  });

  /** Indica si se pueden agregar más filas (quedan almacenes activos sin asignar). */
  public readonly canAddMore = computed<boolean>(() => {
    return !this.disabled() && this.unselectedWarehouses().length > 0;
  });

  ngOnInit(): void {
    if (this.warehouses() === null && this.warehousesService) {
      this.loadActiveWarehouses();
    }

    this.rowsArray.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.syncAndEmit();
      });

    this.syncAndEmit();
  }

  private loadActiveWarehouses(): void {
    if (!this.warehousesService) return;
    this.isLoadingWarehouses.set(true);
    this.warehousesService
      .listActive()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.isLoadingWarehouses.set(false);
          this.fetchedWarehouses.set(list || []);
        },
        error: () => {
          this.isLoadingWarehouses.set(false);
        },
      });
  }

  /**
   * Agrega una nueva fila de distribución seleccionando por defecto
   * el almacén principal (si está libre) o el primer almacén disponible.
   */
  public onAddRow(preferredWarehouseId?: string): void {
    if (this.disabled()) return;

    const unselected = this.unselectedWarehouses();
    let defaultWarehouseId = '';

    if (preferredWarehouseId && !this.selectedWarehouseIds().has(preferredWarehouseId)) {
      defaultWarehouseId = preferredWarehouseId;
    } else if (this.rowsArray.length === 0) {
      const main = this.mainActiveWarehouse();
      defaultWarehouseId =
        main && !this.selectedWarehouseIds().has(main.id)
          ? main.id
          : (unselected[0]?.id ?? '');
    } else {
      defaultWarehouseId = unselected[0]?.id ?? '';
    }

    const rowGroup: LotDistributionRowForm = this.fb.nonNullable.group({
      warehouseId: [defaultWarehouseId, [Validators.required]],
      quantity: [0, [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)]],
      minStockAlert: [5, [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)]],
    });

    this.rowsArray.push(rowGroup);
    this.syncAndEmit();
  }

  /**
   * Pre-agrega el almacén principal activo con un clic cuando la lista está vacía.
   */
  public onAddMainWarehouse(): void {
    const main = this.mainActiveWarehouse();
    if (!main || this.disabled()) return;
    this.onAddRow(main.id);
  }

  /**
   * Elimina una fila de distribución por su índice.
   */
  public onRemoveRow(index: number): void {
    if (this.disabled() || index < 0 || index >= this.rowsArray.length) return;
    this.rowsArray.removeAt(index);
    this.syncAndEmit();
  }

  /**
   * Limpia todas las filas de distribución (usado al descartar cambios).
   */
  public reset(): void {
    this.rowsArray.clear();
    this.syncAndEmit();
  }

  /**
   * Marca todos los controles del FormArray como tocados para mostrar validaciones.
   */
  public markAllAsTouched(): void {
    this.rowsArray.markAllAsTouched();
  }

  /**
   * Determina si un almacén ya está seleccionado en otra fila distinta a `currentIndex`.
   */
  public isWarehouseUsedInOtherRow(warehouseId: string, currentIndex: number): boolean {
    if (!warehouseId) return false;
    return this.rowSnapshots().some(
      (snap, idx) => idx !== currentIndex && snap.warehouseId === warehouseId
    );
  }

  /**
   * Retorna el objeto FormGroup tipado de una fila para su uso en plantilla.
   */
  public getRowGroup(index: number): LotDistributionRowForm {
    return this.rowsArray.at(index);
  }

  private syncAndEmit(): void {
    const snapshots: DistributionRowSnapshot[] = this.rowsArray.controls.map((group) => {
      const raw = group.getRawValue();
      return {
        warehouseId: raw.warehouseId ?? '',
        quantity: Number(raw.quantity ?? 0),
        minStockAlert: Number(raw.minStockAlert ?? 5),
        valid: group.valid,
      };
    });

    this.rowSnapshots.set(snapshots);

    const hasDup = (() => {
      const ids = snapshots.map((s) => s.warehouseId).filter(Boolean);
      return new Set(ids).size !== ids.length;
    })();

    const allValid = snapshots.length === 0 || (!hasDup && snapshots.every((s) => s.valid));

    const payload: LotDistributionInput[] = snapshots
      .filter((s) => !!s.warehouseId)
      .map((s) => ({
        warehouseId: s.warehouseId,
        quantity: Number.isFinite(s.quantity) ? Math.max(0, Math.trunc(s.quantity)) : 0,
        minStockAlert: Number.isFinite(s.minStockAlert) ? Math.max(0, Math.trunc(s.minStockAlert)) : 5,
      }));

    this.distributionsChange.emit(payload);
    this.validityChange.emit(allValid);
  }
}
