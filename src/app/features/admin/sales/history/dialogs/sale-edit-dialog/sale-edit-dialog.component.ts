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
import { MatSnackBar } from '@angular/material/snack-bar';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { SalesService } from '../../../../../../core/services/sales/sales.service';
import { Sale, UpdateSaleRequest } from '../../../../../../core/models/sale.models';
import {
  SalesChannel,
  SalesChannelVisual,
  getSalesChannelVisual,
} from '../../../../../../core/models/sales-channel.models';

export interface SaleEditDialogData {
  sale: Sale;
  channels?: SalesChannel[];
}

@Component({
  selector: 'app-sale-edit-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule],
  templateUrl: './sale-edit-dialog.component.html',
  styleUrls: ['./sale-edit-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SaleEditDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<SaleEditDialogComponent>);
  private readonly salesService = inject(SalesService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly data = inject<SaleEditDialogData>(MAT_DIALOG_DATA);
  public readonly sale = this.data.sale;

  public readonly isSubmitting = signal<boolean>(false);
  public readonly isLoadingChannels = signal<boolean>(false);
  public readonly serverErrorMessage = signal<string | null>(null);
  public readonly channels = signal<SalesChannel[]>(
    this.data.channels && this.data.channels.length > 0
      ? this.data.channels
      : [
          {
            id: this.sale.channelId,
            name: this.sale.channelName,
            code: this.sale.channelCode,
            isActive: true,
          },
        ]
  );

  public readonly selectedChannelId = signal<string>(this.sale.channelId);

  public readonly selectedChannelVisual = computed<SalesChannelVisual>(() => {
    const ch = this.channels().find((c) => c.id === this.selectedChannelId());
    return getSalesChannelVisual(ch?.code ?? this.sale.channelCode);
  });

  public readonly form = this.fb.group({
    channelId: [this.sale.channelId, [Validators.required]],
    saleDate: [this.toDateTimeLocal(this.sale.saleDate), [Validators.required]],
    observations: [this.sale.observations ?? '', [Validators.maxLength(500)]],
  });

  ngOnInit(): void {
    this.form.controls.channelId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((id) => {
        if (id) {
          this.selectedChannelId.set(id);
        }
      });

    if (!this.data.channels || this.data.channels.length === 0) {
      this.loadChannels();
    }
  }

  private loadChannels(): void {
    this.isLoadingChannels.set(true);
    this.salesService
      .getChannels(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.isLoadingChannels.set(false);
          if (list.length > 0) {
            const exists = list.some((c) => c.id === this.sale.channelId);
            const merged = exists
              ? list
              : [
                  {
                    id: this.sale.channelId,
                    name: `${this.sale.channelName} (Actual)`,
                    code: this.sale.channelCode,
                    isActive: false,
                  },
                  ...list,
                ];
            this.channels.set(merged);
          }
        },
        error: () => {
          this.isLoadingChannels.set(false);
        },
      });
  }

  public onSubmit(): void {
    if (this.isSubmitting()) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.serverErrorMessage.set(null);

    const raw = this.form.getRawValue();
    const obsTrimmed = (raw.observations ?? '').trim();
    const parsedDate = raw.saleDate ? new Date(raw.saleDate) : null;

    const payload: UpdateSaleRequest = {
      channelId: raw.channelId ?? this.sale.channelId,
      ...(parsedDate && !Number.isNaN(parsedDate.getTime())
        ? { saleDate: parsedDate.toISOString() }
        : {}),
      observations: obsTrimmed.length > 0 ? obsTrimmed : null,
    };

    this.salesService
      .update(this.sale.id, payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.isSubmitting.set(false);
          this.snackBar.open(
            `Venta ${updated.saleNumber} actualizada exitosamente.`,
            'Cerrar',
            { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
          this.dialogRef.close(updated);
        },
        error: (err: HttpErrorResponse) => {
          this.isSubmitting.set(false);
          const msg = Array.isArray(err?.error?.message)
            ? err.error.message.join(' · ')
            : err?.error?.message ?? 'No se pudo actualizar la venta.';
          this.serverErrorMessage.set(msg);
        },
      });
  }

  public onCancel(): void {
    if (this.isSubmitting()) return;
    this.dialogRef.close(null);
  }

  private toDateTimeLocal(isoString: string): string {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
}
