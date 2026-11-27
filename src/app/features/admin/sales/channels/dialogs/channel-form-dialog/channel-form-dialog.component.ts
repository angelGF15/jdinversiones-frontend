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

import { SalesChannelsService } from '../../../../../../core/services/sales-channels/sales-channels.service';
import {
  SalesChannel,
  SalesChannelVisual,
  CreateSalesChannelRequest,
  UpdateSalesChannelRequest,
  getSalesChannelVisual,
  isSystemSalesChannelCode,
} from '../../../../../../core/models/sales-channel.models';

export interface ChannelFormDialogData {
  mode: 'create' | 'edit';
  channel?: SalesChannel;
}

@Component({
  selector: 'app-channel-form-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule],
  templateUrl: './channel-form-dialog.component.html',
  styleUrls: ['./channel-form-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelFormDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<ChannelFormDialogComponent>);
  private readonly salesChannelsService = inject(SalesChannelsService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly data: ChannelFormDialogData = inject(MAT_DIALOG_DATA, { optional: true }) ?? {
    mode: 'create',
  };

  public readonly isEdit = this.data.mode === 'edit' && !!this.data.channel;
  public readonly isSystemChannel =
    !!this.data.channel &&
    (this.data.channel.isSystem === true || isSystemSalesChannelCode(this.data.channel.code));

  public readonly isSubmitting = signal<boolean>(false);
  public readonly serverErrorMessage = signal<string | null>(null);
  public readonly codePreview = signal<string>(this.data.channel?.code ?? '');
  public readonly namePreview = signal<string>(this.data.channel?.name ?? '');

  public readonly visualPreview = computed<SalesChannelVisual>(() =>
    getSalesChannelVisual(this.codePreview())
  );

  private codeManuallyEdited = this.isEdit;

  public readonly form = this.fb.group({
    name: [
      this.data.channel?.name ?? '',
      [Validators.required, Validators.minLength(2), Validators.maxLength(80)],
    ],
    code: [
      {
        value: this.data.channel?.code ?? '',
        disabled: this.isEdit && this.isSystemChannel,
      },
      [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(30),
        Validators.pattern(/^[a-z0-9_-]+$/),
      ],
    ],
    isActive: [this.data.channel?.isActive ?? true],
  });

  ngOnInit(): void {
    this.form.controls.name.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => {
        const name = val ?? '';
        this.namePreview.set(name);

        if (this.form.controls.name.hasError('duplicated')) {
          this.clearControlError('name', 'duplicated');
        }

        if (!this.isEdit && !this.codeManuallyEdited) {
          const slug = this.toSlug(name);
          this.form.controls.code.setValue(slug, { emitEvent: false });
          this.codePreview.set(slug);
        }
      });

    this.form.controls.code.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => {
        this.codeManuallyEdited = true;
        const normalized = (val ?? '').toLowerCase().trim();
        this.codePreview.set(normalized);

        if (this.form.controls.code.hasError('duplicated')) {
          this.clearControlError('code', 'duplicated');
        }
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
    const name = (raw.name ?? '').trim();
    const code = (raw.code ?? '').trim().toLowerCase();
    const isActive = !!raw.isActive;

    if (this.isEdit && this.data.channel) {
      const payload: UpdateSalesChannelRequest = {
        name,
        isActive,
        ...(this.isSystemChannel ? {} : { code }),
      };

      this.salesChannelsService
        .update(this.data.channel.id, payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (updated) => {
            this.isSubmitting.set(false);
            this.snackBar.open(
              `Canal "${updated.name}" actualizado exitosamente.`,
              'Cerrar',
              { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
            );
            this.dialogRef.close(updated);
          },
          error: (err: HttpErrorResponse) => this.handleServerError(err),
        });
    } else {
      const payload: CreateSalesChannelRequest = {
        name,
        code,
        isActive,
      };

      this.salesChannelsService
        .create(payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (created) => {
            this.isSubmitting.set(false);
            this.snackBar.open(
              `Canal "${created.name}" creado exitosamente.`,
              'Cerrar',
              { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
            );
            this.dialogRef.close(created);
          },
          error: (err: HttpErrorResponse) => this.handleServerError(err),
        });
    }
  }

  public onCancel(): void {
    if (this.isSubmitting()) return;
    this.dialogRef.close(null);
  }

  private handleServerError(err: HttpErrorResponse): void {
    this.isSubmitting.set(false);

    const rawMsg = Array.isArray(err?.error?.message)
      ? err.error.message.join(' · ')
      : err?.error?.message;
    const msg = rawMsg || 'Ocurrió un error al guardar el canal de venta.';
    const errorCode = err?.error?.code as string | undefined;

    if (err.status === 409) {
      if (
        errorCode === 'CHANNEL_CODE_DUPLICATED' ||
        msg.toLowerCase().includes('código') ||
        msg.toLowerCase().includes('code')
      ) {
        this.form.controls.code.setErrors({
          ...(this.form.controls.code.errors ?? {}),
          duplicated: msg,
        });
        this.form.controls.code.markAsTouched();
        return;
      }

      if (
        errorCode === 'CHANNEL_NAME_DUPLICATED' ||
        msg.toLowerCase().includes('nombre') ||
        msg.toLowerCase().includes('name')
      ) {
        this.form.controls.name.setErrors({
          ...(this.form.controls.name.errors ?? {}),
          duplicated: msg,
        });
        this.form.controls.name.markAsTouched();
        return;
      }
    }

    this.serverErrorMessage.set(msg);
  }

  private clearControlError(controlName: 'name' | 'code', errorKey: string): void {
    const control = this.form.controls[controlName];
    const errors = { ...(control.errors ?? {}) };
    delete errors[errorKey];
    control.setErrors(Object.keys(errors).length > 0 ? errors : null);
  }

  private toSlug(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30);
  }
}
