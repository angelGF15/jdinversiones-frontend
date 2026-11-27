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
import { Router } from '@angular/router';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { AuthState } from '../../../../../../core/auth/auth.state';
import { HasPermissionDirective } from '../../../../../../core/directives/has-permission.directive';
import { SalesService } from '../../../../../../core/services/sales/sales.service';
import { Sale } from '../../../../../../core/models/sale.models';
import {
  SalesChannelVisual,
  getSalesChannelVisual,
} from '../../../../../../core/models/sales-channel.models';

export interface SaleDetailDialogData {
  saleId: string;
  sale?: Sale;
}

@Component({
  selector: 'app-sale-detail-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, HasPermissionDirective],
  templateUrl: './sale-detail-dialog.component.html',
  styleUrls: ['./sale-detail-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SaleDetailDialogComponent implements OnInit {
  public readonly dialogRef = inject(MatDialogRef<SaleDetailDialogComponent>);
  public readonly data = inject<SaleDetailDialogData>(MAT_DIALOG_DATA);
  private readonly authState = inject(AuthState);
  private readonly salesService = inject(SalesService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  public readonly sale = signal<Sale | null>(this.data?.sale ?? null);
  public readonly isLoading = signal<boolean>(true);
  public readonly errorMessage = signal<string | null>(null);

  public readonly canViewCustomer = computed<boolean>(() =>
    this.authState.hasPermission('CUSTOMER_VIEW')
  );

  public readonly channelVisual = computed<SalesChannelVisual>(() =>
    getSalesChannelVisual(this.sale()?.channelCode)
  );

  ngOnInit(): void {
    this.loadDetail();
  }

  public loadDetail(): void {
    const id = this.data?.saleId || this.data?.sale?.id;
    if (!id) {
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.salesService
      .getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.sale.set(detail);
          this.isLoading.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.isLoading.set(false);
          if (!this.sale()) {
            const msg = Array.isArray(err?.error?.message)
              ? err.error.message.join(' · ')
              : err?.error?.message ?? 'No se pudo cargar el detalle de la venta.';
            this.errorMessage.set(msg);
          }
        },
      });
  }

  public navigateToLot(lotId: string): void {
    this.dialogRef.close();
    this.router.navigate(['/admin/inventory/lots', lotId]);
  }

  public navigateToCustomer(customerId: string): void {
    this.dialogRef.close();
    this.router.navigate(['/admin/customers', customerId]);
  }

  public onClose(): void {
    this.dialogRef.close();
  }
}
