import {
  Component,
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { InventoryMovementsService } from '../../../../../../core/services/inventory-movements/inventory-movements.service';
import { InventoryStockItem } from '../../../../../../core/models/inventory-movement.models';

export interface MinStockAlertDialogData {
  stockItem: InventoryStockItem;
}

@Component({
  selector: 'app-min-stock-alert-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule],
  templateUrl: './min-stock-alert-dialog.component.html',
  styleUrls: ['./min-stock-alert-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MinStockAlertDialogComponent {
  public readonly dialogRef = inject(MatDialogRef<MinStockAlertDialogComponent>);
  public readonly data = inject<MinStockAlertDialogData>(MAT_DIALOG_DATA);
  private readonly fb = inject(FormBuilder);
  private readonly movementsService = inject(InventoryMovementsService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly isSubmitting = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);
  public readonly thresholdValue = signal<number>(this.data.stockItem.minStockAlert);

  public readonly form: FormGroup = this.fb.group({
    minStockAlert: [
      this.data.stockItem.minStockAlert,
      [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)],
    ],
  });

  public readonly willTriggerLowStock = computed<boolean>(() => {
    const threshold = Number(this.thresholdValue());
    if (!Number.isFinite(threshold) || threshold < 0) return false;
    return this.data.stockItem.quantityAvailable <= threshold;
  });

  constructor() {
    this.form
      .get('minStockAlert')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => {
        const parsed = Number(val);
        this.thresholdValue.set(Number.isFinite(parsed) ? parsed : 0);
        this.errorMessage.set(null);
      });
  }

  public onSubmit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.isSubmitting()) return;

    const minStockAlert = Number(this.form.get('minStockAlert')?.value);
    const { lotId, warehouseId, lotNumber, warehouseName } = this.data.stockItem;

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    this.movementsService
      .updateMinStockAlert(lotId, warehouseId, minStockAlert)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated: InventoryStockItem) => {
          this.isSubmitting.set(false);
          this.snackBar.open(
            `Alerta mínima de ${lotNumber} en "${warehouseName}" actualizada a ${updated.minStockAlert} unidades.`,
            'Cerrar',
            {
              duration: 4000,
              horizontalPosition: 'right',
              verticalPosition: 'top',
            }
          );
          this.dialogRef.close(updated);
        },
        error: (err: HttpErrorResponse) => {
          this.isSubmitting.set(false);
          const msg = Array.isArray(err?.error?.message)
            ? err.error.message.join(' · ')
            : err?.error?.message ?? 'No se pudo actualizar el umbral mínimo de alerta.';
          this.errorMessage.set(msg);
        },
      });
  }

  public onCancel(): void {
    this.dialogRef.close(null);
  }
}
