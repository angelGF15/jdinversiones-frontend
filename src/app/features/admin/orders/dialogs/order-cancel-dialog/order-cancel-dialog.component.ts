import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { OrdersService } from '../../../../../core/services/orders/orders.service';
import { OrderDetail } from '../../../../../core/models/order.models';

export interface OrderCancelDialogData {
  orderId: string;
  orderNumber: string;
  isQuote?: boolean;
  total?: number;
}

export const ORDER_CANCEL_REASON_PRESETS: readonly string[] = [
  'Pago no confirmado',
  'Cliente solicitó cancelación',
  'Sin disponibilidad en bodega',
  'Pedido duplicado por error',
];

export const QUOTE_CANCEL_REASON_PRESETS: readonly string[] = [
  'Cotización expirada',
  'Cliente solicitó cancelación',
  'Reemplazada por una nueva cotización',
  'Sin disponibilidad en bodega',
];

@Component({
  selector: 'app-order-cancel-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule],
  templateUrl: './order-cancel-dialog.component.html',
  styleUrls: ['./order-cancel-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderCancelDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<OrderCancelDialogComponent>);
  private readonly ordersService = inject(OrdersService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly data = inject<OrderCancelDialogData>(MAT_DIALOG_DATA);
  public readonly isQuote = Boolean(this.data.isQuote);
  public readonly presets = this.isQuote
    ? QUOTE_CANCEL_REASON_PRESETS
    : ORDER_CANCEL_REASON_PRESETS;

  public readonly minLength = 3;
  public readonly maxLength = 150;

  public readonly isSubmitting = signal<boolean>(false);
  public readonly serverErrorMessage = signal<string | null>(null);
  public readonly reasonText = signal<string>('');

  public readonly reasonLength = computed<number>(() => this.reasonText().trim().length);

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

    this.ordersService
      .updateStatus(this.data.orderId, {
        statusCode: 'cancelled',
        cancellationReason: trimmed,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated: OrderDetail) => {
          this.isSubmitting.set(false);
          const docLabel = this.isQuote ? 'Cotización' : 'Orden';
          this.snackBar.open(
            `${docLabel} ${updated.orderNumber} cancelada correctamente.`,
            'Cerrar',
            { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
          this.dialogRef.close(updated);
        },
        error: (err: HttpErrorResponse) => {
          this.isSubmitting.set(false);
          const msg = Array.isArray(err?.error?.message)
            ? err.error.message.join(' · ')
            : (err?.error?.message ?? 'No se pudo cancelar el documento.');
          this.serverErrorMessage.set(msg);
        },
      });
  }

  public onCancel(): void {
    if (this.isSubmitting()) return;
    this.dialogRef.close(null);
  }
}
