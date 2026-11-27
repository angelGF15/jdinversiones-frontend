import {
  Component,
  DestroyRef,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { SalesService } from '../../../../../../core/services/sales/sales.service';
import { Sale } from '../../../../../../core/models/sale.models';

export interface SaleVoidDialogData {
  sale: Sale;
}

export const SALE_VOID_REASON_PRESETS: readonly string[] = [
  'Error en productos o cantidades facturadas',
  'Error en precio o descuento aplicado',
  'Cliente canceló la compra antes de entrega',
  'Devolución inmediata en tienda',
  'Venta duplicada por error operativo',
];

@Component({
  selector: 'app-sale-void-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule],
  templateUrl: './sale-void-dialog.component.html',
  styleUrls: ['./sale-void-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SaleVoidDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<SaleVoidDialogComponent>);
  private readonly salesService = inject(SalesService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly data = inject<SaleVoidDialogData>(MAT_DIALOG_DATA);
  public readonly sale = this.data.sale;

  public readonly presets = SALE_VOID_REASON_PRESETS;
  public readonly maxLength = 150;
  public readonly minLength = 3;

  public readonly isSubmitting = signal<boolean>(false);
  public readonly serverErrorMessage = signal<string | null>(null);
  public readonly reasonText = signal<string>('');

  public readonly reasonLength = computed<number>(
    () => this.reasonText().trim().length
  );

  public readonly isReasonValid = computed<boolean>(
    () => this.reasonLength() >= this.minLength && this.reasonLength() <= this.maxLength
  );

  public readonly form = this.fb.group({
    cancellationReason: [
      '',
      [
        Validators.required,
        Validators.minLength(this.minLength),
        Validators.maxLength(this.maxLength),
      ],
    ],
  });

  constructor() {
    this.form.controls.cancellationReason.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => {
        this.reasonText.set(val ?? '');
      });
  }

  public applyPreset(preset: string): void {
    this.form.controls.cancellationReason.setValue(preset);
    this.form.controls.cancellationReason.markAsTouched();
    this.reasonText.set(preset);
  }

  public onSubmit(): void {
    if (this.isSubmitting()) return;

    const trimmed = (this.form.controls.cancellationReason.value ?? '').trim();
    if (trimmed.length < this.minLength || trimmed.length > this.maxLength) {
      this.form.controls.cancellationReason.markAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.serverErrorMessage.set(null);

    this.salesService
      .voidSale(this.sale.id, { cancellationReason: trimmed })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (voided) => {
          this.isSubmitting.set(false);
          this.snackBar.open(
            `Venta ${voided.saleNumber} anulada y stock revertido al Kardex.`,
            'Cerrar',
            { duration: 4500, horizontalPosition: 'right', verticalPosition: 'top' }
          );
          this.dialogRef.close(voided);
        },
        error: (err: HttpErrorResponse) => {
          this.isSubmitting.set(false);
          const msg = Array.isArray(err?.error?.message)
            ? err.error.message.join(' · ')
            : err?.error?.message ?? 'No se pudo anular la venta.';
          this.serverErrorMessage.set(msg);
        },
      });
  }

  public onCancel(): void {
    if (this.isSubmitting()) return;
    this.dialogRef.close(null);
  }
}
