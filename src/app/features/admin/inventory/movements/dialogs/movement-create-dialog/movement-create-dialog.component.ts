import {
  Component,
  OnInit,
  DestroyRef,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
} from '@angular/forms';
import {
  MatDialogModule,
  MatDialogRef,
  MAT_DIALOG_DATA,
} from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { InventoryMovementsService } from '../../../../../../core/services/inventory-movements/inventory-movements.service';
import { WarehousesService } from '../../../../../../core/services/warehouses/warehouses.service';
import { ProductsService } from '../../../../../../core/services/products/products.service';
import { LotsService } from '../../../../../../core/services/lots/lots.service';
import {
  AdjustmentDirection,
  CreateInventoryMovementRequest,
  InventoryMovement,
  MovementType,
  MovementTypeName,
} from '../../../../../../core/models/inventory-movement.models';
import { Warehouse } from '../../../../../../core/models/warehouse.models';
import { ProductListItem } from '../../../../../../core/models/product.models';
import { Lot } from '../../../../../../core/models/lot.models';

export interface MovementCreateDialogData {
  warehouseId?: string;
  productId?: string;
  lotId?: string;
  currentBalance?: number;
}

export const MOVEMENT_REASON_PRESETS = [
  'Conteo físico',
  'Merma / Daño',
  'Devolución',
  'Traslado interno',
  'Corrección de inventario',
  'Ingreso por compra',
  'Otro',
] as const;

export const MAX_REASON_LENGTH = 150;
export const MIN_REASON_LENGTH = 3;

@Component({
  selector: 'app-movement-create-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule],
  templateUrl: './movement-create-dialog.component.html',
  styleUrls: ['./movement-create-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MovementCreateDialogComponent implements OnInit {
  public readonly dialogRef = inject(MatDialogRef<MovementCreateDialogComponent>);
  public readonly data = inject<MovementCreateDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  private readonly fb = inject(FormBuilder);
  private readonly movementsService = inject(InventoryMovementsService);
  private readonly warehousesService = inject(WarehousesService);
  private readonly productsService = inject(ProductsService);
  private readonly lotsService = inject(LotsService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly reasonPresets = MOVEMENT_REASON_PRESETS;
  public readonly maxReasonLength = MAX_REASON_LENGTH;

  // --- Catálogos ---
  public readonly warehouses = signal<Warehouse[]>([]);
  public readonly products = signal<ProductListItem[]>([]);
  public readonly lots = signal<Lot[]>([]);
  public readonly movementTypes = signal<MovementType[]>([
    { id: '', name: 'Entrada' },
    { id: '', name: 'Salida' },
    { id: '', name: 'Ajuste' },
  ]);

  // --- Estado UI ---
  public readonly isLoadingCatalogs = signal<boolean>(false);
  public readonly isLoadingLots = signal<boolean>(false);
  public readonly isLoadingBalance = signal<boolean>(false);
  public readonly balanceLoaded = signal<boolean>(
    this.data?.currentBalance !== undefined &&
      Boolean(this.data?.lotId) &&
      Boolean(this.data?.warehouseId)
  );
  public readonly currentBalance = signal<number>(this.data?.currentBalance ?? 0);
  public readonly isSubmitting = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);

  // --- Señales sincronizadas con el formulario reactivo ---
  public readonly selectedProductId = signal<string>(this.data?.productId ?? '');
  public readonly selectedLotId = signal<string>(this.data?.lotId ?? '');
  public readonly selectedWarehouseId = signal<string>(this.data?.warehouseId ?? '');
  public readonly selectedType = signal<MovementTypeName>('Entrada');
  public readonly selectedDirection = signal<AdjustmentDirection | null>(null);
  public readonly quantityValue = signal<number>(1);
  public readonly reasonPresetValue = signal<string>('Conteo físico');
  public readonly notesValue = signal<string>('');
  public readonly isFormValid = signal<boolean>(false);

  public readonly form: FormGroup = this.fb.group({
    productId: [this.data?.productId ?? ''],
    lotId: [this.data?.lotId ?? '', [Validators.required]],
    warehouseId: [this.data?.warehouseId ?? '', [Validators.required]],
    movementTypeName: ['Entrada' as MovementTypeName, [Validators.required]],
    adjustmentDirection: [null as AdjustmentDirection | null],
    quantity: [1, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
    reasonPreset: ['Conteo físico', [Validators.required]],
    notes: [''],
  });

  // --- Cálculos en vivo ---
  public readonly hasLotAndWarehouse = computed<boolean>(
    () => Boolean(this.selectedLotId()) && Boolean(this.selectedWarehouseId())
  );

  public readonly isAdjustmentType = computed<boolean>(
    () => this.selectedType() === 'Ajuste'
  );

  public readonly isOtherReason = computed<boolean>(
    () => this.reasonPresetValue() === 'Otro'
  );

  public readonly effectiveDelta = computed<number>(() => {
    const qty = Number(this.quantityValue());
    if (!Number.isFinite(qty) || qty <= 0) return 0;

    const type = this.selectedType();
    if (type === 'Entrada') return qty;
    if (type === 'Salida') return -qty;
    if (type === 'Ajuste') {
      const dir = this.selectedDirection();
      if (dir === 'increment') return qty;
      if (dir === 'decrement') return -qty;
      return 0;
    }
    return 0;
  });

  public readonly projectedBalance = computed<number>(
    () => this.currentBalance() + this.effectiveDelta()
  );

  public readonly isNegativeBalance = computed<boolean>(
    () => this.hasLotAndWarehouse() && this.projectedBalance() < 0
  );

  public readonly composedReason = computed<string>(() => {
    const preset = (this.reasonPresetValue() ?? '').trim();
    const notes = (this.notesValue() ?? '').trim();

    if (preset === 'Otro') {
      return notes;
    }

    if (notes.length > 0) {
      return `${preset}: ${notes}`;
    }

    return preset;
  });

  public readonly composedReasonLength = computed<number>(
    () => this.composedReason().length
  );

  public readonly reasonValidationError = computed<string | null>(() => {
    const preset = (this.reasonPresetValue() ?? '').trim();
    const notes = (this.notesValue() ?? '').trim();
    const len = this.composedReasonLength();

    if (preset === 'Otro' && notes.length < MIN_REASON_LENGTH) {
      return `Al seleccionar "Otro", debes especificar un motivo de al menos ${MIN_REASON_LENGTH} caracteres.`;
    }
    if (len < MIN_REASON_LENGTH) {
      return `El motivo es obligatorio (mínimo ${MIN_REASON_LENGTH} caracteres).`;
    }
    if (len > MAX_REASON_LENGTH) {
      return `El motivo combinado no puede superar los ${MAX_REASON_LENGTH} caracteres.`;
    }
    if (preset !== 'Otro' && notes.length > 100) {
      return 'Las observaciones adicionales no pueden superar los 100 caracteres.';
    }
    return null;
  });

  public readonly canSubmit = computed<boolean>(() => {
    if (this.isSubmitting()) return false;
    if (!this.isFormValid()) return false;
    if (this.isAdjustmentType() && !this.selectedDirection()) return false;
    if (this.isNegativeBalance()) return false;
    if (this.reasonValidationError() !== null) return false;
    return true;
  });

  ngOnInit(): void {
    this.setupFormSubscriptions();
    this.loadInitialCatalogs();
    this.syncFormValidity();

    if (this.selectedLotId() && this.selectedWarehouseId()) {
      this.refreshCurrentBalance();
    }
  }

  private setupFormSubscriptions(): void {
    this.form
      .get('productId')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((productId: string) => {
        const normalized = productId || '';
        this.selectedProductId.set(normalized);
        this.errorMessage.set(null);
        this.loadLotsForProduct(normalized, true);
      });

    this.form
      .get('lotId')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((lotId: string) => {
        const normalized = lotId || '';
        this.selectedLotId.set(normalized);
        this.errorMessage.set(null);

        if (normalized) {
          const matchedLot = this.lots().find((l) => l.id === normalized);
          if (matchedLot && !this.selectedProductId()) {
            this.selectedProductId.set(matchedLot.productId);
            this.form.get('productId')?.setValue(matchedLot.productId, { emitEvent: false });
          }
        }

        if (normalized && this.selectedWarehouseId()) {
          this.refreshCurrentBalance();
        } else {
          this.balanceLoaded.set(false);
          this.currentBalance.set(0);
        }
      });

    this.form
      .get('warehouseId')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((warehouseId: string) => {
        const normalized = warehouseId || '';
        this.selectedWarehouseId.set(normalized);
        this.errorMessage.set(null);

        if (normalized && this.selectedLotId()) {
          this.refreshCurrentBalance();
        } else {
          this.balanceLoaded.set(false);
          this.currentBalance.set(0);
        }
      });

    this.form
      .get('movementTypeName')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((typeName: MovementTypeName) => {
        this.selectedType.set(typeName);
        this.errorMessage.set(null);
        this.updateAdjustmentDirectionValidator(typeName);
      });

    this.form
      .get('adjustmentDirection')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((dir: AdjustmentDirection | null) => {
        this.selectedDirection.set(dir);
        this.errorMessage.set(null);
      });

    this.form
      .get('quantity')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val: unknown) => {
        const num = Number(val);
        this.quantityValue.set(Number.isFinite(num) ? num : 0);
        this.errorMessage.set(null);
      });

    this.form
      .get('reasonPreset')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((preset: string) => {
        this.reasonPresetValue.set(preset || '');
        this.errorMessage.set(null);
      });

    this.form
      .get('notes')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((notes: string) => {
        this.notesValue.set(notes || '');
        this.errorMessage.set(null);
      });

    this.form.statusChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncFormValidity());

    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncFormValidity());
  }

  private syncFormValidity(): void {
    this.isFormValid.set(this.form.valid);
  }

  private updateAdjustmentDirectionValidator(typeName: MovementTypeName): void {
    const dirControl = this.form.get('adjustmentDirection');
    if (!dirControl) return;

    if (typeName === 'Ajuste') {
      dirControl.setValidators([Validators.required]);
    } else {
      dirControl.clearValidators();
      dirControl.setValue(null, { emitEvent: false });
      this.selectedDirection.set(null);
    }
    dirControl.updateValueAndValidity();
    this.syncFormValidity();
  }

  private loadInitialCatalogs(): void {
    this.isLoadingCatalogs.set(true);

    this.warehousesService
      .listActive()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.warehouses.set(list);
          this.isLoadingCatalogs.set(false);
        },
        error: () => {
          this.isLoadingCatalogs.set(false);
        },
      });

    this.productsService
      .list({ page: 1, limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.products.set(res.items),
        error: () => {},
      });

    this.movementsService
      .listTypes()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (types) => {
          if (types.length > 0) {
            this.movementTypes.set(types);
          }
        },
        error: () => {},
      });

    this.loadLotsForProduct(this.selectedProductId(), false);
  }

  private loadLotsForProduct(productId: string, resetLotIfMismatched: boolean): void {
    this.isLoadingLots.set(true);

    const request$: Observable<Lot[]> = productId
      ? this.lotsService.listByProduct(productId)
      : this.lotsService.list({ page: 1, limit: 100 }).pipe(map((res) => res.items));

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items: Lot[]) => {
        this.lots.set(items);
        this.isLoadingLots.set(false);

        if (resetLotIfMismatched) {
          const currentLotId = this.selectedLotId();
          if (currentLotId && !items.some((l) => l.id === currentLotId)) {
            this.form.get('lotId')?.setValue('');
          }
        }
      },
      error: () => {
        this.isLoadingLots.set(false);
      },
    });
  }

  public refreshCurrentBalance(): void {
    const lotId = this.selectedLotId();
    const warehouseId = this.selectedWarehouseId();
    if (!lotId || !warehouseId) return;

    this.isLoadingBalance.set(true);

    this.movementsService
      .listStock({ lotId, warehouseId, page: 1, limit: 1 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const item = res.items[0];
          this.currentBalance.set(item ? item.quantityAvailable : 0);
          this.balanceLoaded.set(true);
          this.isLoadingBalance.set(false);
        },
        error: () => {
          this.isLoadingBalance.set(false);
        },
      });
  }

  public selectMovementType(typeName: MovementTypeName): void {
    if (this.isSubmitting()) return;
    this.form.get('movementTypeName')?.setValue(typeName);
  }

  public selectAdjustmentDirection(direction: AdjustmentDirection): void {
    if (this.isSubmitting()) return;
    this.form.get('adjustmentDirection')?.setValue(direction);
  }

  public onSubmit(): void {
    this.form.markAllAsTouched();
    if (!this.canSubmit()) return;

    const raw = this.form.getRawValue();
    const typeName = raw.movementTypeName as MovementTypeName;
    const matchedType = this.movementTypes().find((t) => t.name === typeName);
    const preset = (raw.reasonPreset as string).trim();
    const trimmedNotes = ((raw.notes as string) ?? '').trim();

    const payload: CreateInventoryMovementRequest = {
      lotId: raw.lotId,
      warehouseId: raw.warehouseId,
      movementTypeName: typeName,
      ...(matchedType?.id ? { movementTypeId: matchedType.id } : {}),
      ...(typeName === 'Ajuste' && raw.adjustmentDirection
        ? { adjustmentDirection: raw.adjustmentDirection as AdjustmentDirection }
        : {}),
      quantity: Number(raw.quantity),
      reason: preset === 'Otro' ? trimmedNotes : preset,
      ...(preset !== 'Otro' && trimmedNotes.length > 0 ? { notes: trimmedNotes } : {}),
    };

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    this.movementsService
      .create(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created: InventoryMovement) => {
          this.isSubmitting.set(false);
          const sign = created.signedDelta >= 0 ? `+${created.signedDelta}` : `${created.signedDelta}`;
          this.snackBar.open(
            `Movimiento "${created.movementTypeName}" (${sign}) registrado exitosamente. Nuevo saldo: ${created.balanceAfter}.`,
            'Cerrar',
            {
              duration: 4500,
              horizontalPosition: 'right',
              verticalPosition: 'top',
            }
          );
          this.dialogRef.close(created);
        },
        error: (err: HttpErrorResponse) => {
          this.isSubmitting.set(false);
          const msg = this.extractErrorMessage(err);
          this.errorMessage.set(msg);

          // Ante 409 (ej. INSUFFICIENT_STOCK por descuento concurrente), refrescar saldo en vivo
          if (err.status === 409) {
            this.refreshCurrentBalance();
          }
        },
      });
  }

  public onCancel(): void {
    this.dialogRef.close(null);
  }

  private extractErrorMessage(err: HttpErrorResponse): string {
    if (Array.isArray(err?.error?.message)) {
      return err.error.message.join(' · ');
    }
    return err?.error?.message ?? 'Ocurrió un error al registrar el movimiento de inventario.';
  }
}
