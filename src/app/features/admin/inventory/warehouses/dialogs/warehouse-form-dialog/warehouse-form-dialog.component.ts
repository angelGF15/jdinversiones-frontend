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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { WarehousesService } from '../../../../../../core/services/warehouses/warehouses.service';
import {
  Warehouse,
  WarehouseStatus,
  WarehouseStatusCode,
  CreateWarehouseRequest,
  UpdateWarehouseRequest,
} from '../../../../../../core/models/warehouse.models';

export interface WarehouseFormData {
  mode: 'create' | 'edit';
  warehouse?: Warehouse;
  statuses?: WarehouseStatus[];
  isFirstWarehouse?: boolean;
}

const DEFAULT_WAREHOUSE_STATUSES: WarehouseStatus[] = [
  { id: 'active', code: 'active', name: 'Activo' },
  { id: 'maintenance', code: 'maintenance', name: 'Mantenimiento' },
  { id: 'inactive', code: 'inactive', name: 'Inactivo' },
  { id: 'closed', code: 'closed', name: 'Cerrado' },
];

@Component({
  selector: 'app-warehouse-form-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
  ],
  templateUrl: './warehouse-form-dialog.component.html',
  styleUrls: ['./warehouse-form-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WarehouseFormDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<WarehouseFormDialogComponent>);
  private readonly warehousesService = inject(WarehousesService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly data: WarehouseFormData = inject(MAT_DIALOG_DATA, { optional: true }) ?? {
    mode: 'create',
  };

  public readonly isEdit = this.data.mode === 'edit' && !!this.data.warehouse;
  public readonly isFirstWarehouse = !!this.data.isFirstWarehouse && !this.isEdit;
  public readonly isCurrentlyMain = !!this.data.warehouse?.isMain;
  public readonly isMainLocked = this.isFirstWarehouse || (this.isEdit && this.isCurrentlyMain);

  public readonly hasStock = computed(() => {
    const wh = this.data.warehouse;
    if (!wh) return false;
    return (wh.totalUnitsAvailable ?? 0) + (wh.totalUnitsReserved ?? 0) > 0;
  });

  public readonly isSubmitting = signal<boolean>(false);
  public readonly serverErrorMessage = signal<string | null>(null);
  public readonly statuses = signal<WarehouseStatus[]>(
    this.data.statuses && this.data.statuses.length > 0
      ? this.data.statuses
      : DEFAULT_WAREHOUSE_STATUSES
  );

  public readonly isMainChecked = signal<boolean>(
    this.isFirstWarehouse ? true : (this.data.warehouse?.isMain ?? false)
  );

  public readonly form = this.fb.group({
    name: [
      this.data.warehouse?.name ?? '',
      [Validators.required, Validators.minLength(2), Validators.maxLength(100)],
    ],
    address: [this.data.warehouse?.address ?? '', [Validators.maxLength(255)]],
    isMain: [
      {
        value: this.isFirstWarehouse ? true : (this.data.warehouse?.isMain ?? false),
        disabled: this.isMainLocked,
      },
    ],
    statusCode: [
      {
        value: (this.isFirstWarehouse || this.isCurrentlyMain
          ? 'active'
          : (this.data.warehouse?.statusCode ?? 'active')) as WarehouseStatusCode,
        disabled: this.isFirstWarehouse || this.isCurrentlyMain,
      },
      [Validators.required],
    ],
  });

  ngOnInit(): void {
    if (!this.data.statuses || this.data.statuses.length === 0) {
      this.warehousesService
        .listStatuses()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (catalog) => {
            if (catalog && catalog.length > 0) {
              this.statuses.set(catalog);
            }
          },
          error: () => {
            // Mantiene el catálogo por defecto en caso de falla transitoria
          },
        });
    }

    // Limpiar error 'duplicated' al modificar el nombre
    this.form.controls.name.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.form.controls.name.hasError('duplicated')) {
          this.clearDuplicatedError();
        }
      });

    // Invariante: si isMain es true, statusCode debe permanecer en 'active'
    this.form.controls.isMain.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((checked) => {
        const isMain = !!checked;
        this.isMainChecked.set(isMain);

        if (isMain) {
          this.form.controls.statusCode.setValue('active', { emitEvent: false });
          this.form.controls.statusCode.disable({ emitEvent: false });
        } else if (!this.isMainLocked) {
          this.form.controls.statusCode.enable({ emitEvent: false });
        }
      });
  }

  public isStatusOptionDisabled(code: WarehouseStatusCode): boolean {
    if (this.isMainChecked() && code !== 'active') {
      return true;
    }
    if (this.isEdit && code === 'closed' && this.hasStock()) {
      return true;
    }
    return false;
  }

  public getStatusLabel(status: WarehouseStatus): string {
    switch (status.code) {
      case 'active':
        return 'Activo';
      case 'maintenance':
        return 'Mantenimiento';
      case 'inactive':
        return 'Inactivo';
      case 'closed':
        return 'Cerrado';
      default:
        return status.name;
    }
  }

  public onSubmit(): void {
    if (this.form.invalid || this.isSubmitting()) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.serverErrorMessage.set(null);

    const raw = this.form.getRawValue();
    const name = (raw.name ?? '').trim();
    const trimmedAddress = (raw.address ?? '').trim();
    const isMain = !!raw.isMain;
    const statusCode: WarehouseStatusCode = isMain
      ? 'active'
      : ((raw.statusCode ?? 'active') as WarehouseStatusCode);

    if (this.isEdit && this.data.warehouse) {
      const updatePayload: UpdateWarehouseRequest = {
        name,
        address: trimmedAddress ? trimmedAddress : null,
      };

      if (!this.isCurrentlyMain) {
        updatePayload.isMain = isMain;
        updatePayload.statusCode = statusCode;
      }

      this.warehousesService
        .update(this.data.warehouse.id, updatePayload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (saved) => {
            this.isSubmitting.set(false);
            this.snackBar.open(
              `Almacén "${saved.name}" actualizado exitosamente`,
              'Cerrar',
              { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
            );
            this.dialogRef.close(saved);
          },
          error: (err: HttpErrorResponse) => this.handleHttpError(err),
        });
    } else {
      const createPayload: CreateWarehouseRequest = {
        name,
        isMain,
        statusCode,
      };

      if (trimmedAddress) {
        createPayload.address = trimmedAddress;
      }

      this.warehousesService
        .create(createPayload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (saved) => {
            this.isSubmitting.set(false);
            this.snackBar.open(
              `Almacén "${saved.name}" registrado exitosamente`,
              'Cerrar',
              { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
            );
            this.dialogRef.close(saved);
          },
          error: (err: HttpErrorResponse) => this.handleHttpError(err),
        });
    }
  }

  public onCancel(): void {
    this.dialogRef.close(null);
  }

  private clearDuplicatedError(): void {
    const control = this.form.controls.name;
    if (control.errors) {
      const errors = { ...control.errors };
      delete errors['duplicated'];
      control.setErrors(Object.keys(errors).length > 0 ? errors : null);
    }
  }

  private handleHttpError(err: HttpErrorResponse): void {
    this.isSubmitting.set(false);
    const msg = Array.isArray(err.error?.message)
      ? err.error.message.join(' · ')
      : err.error?.message ?? 'Ocurrió un error al procesar la solicitud.';

    if (err.status === 409) {
      const lower = msg.toLowerCase();
      if (lower.includes('nombre') || lower.includes('name') || lower.includes('existe')) {
        this.form.controls.name.setErrors({ duplicated: msg });
        this.form.controls.name.markAsTouched();
        return;
      }
    }

    this.serverErrorMessage.set(msg);
  }
}
