import {
  Component,
  OnInit,
  DestroyRef,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  MatDialogModule,
  MatDialogRef,
  MAT_DIALOG_DATA,
} from '@angular/material/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { InventoryMovementsService } from '../../../../../../core/services/inventory-movements/inventory-movements.service';
import { ProductConsolidatedStock } from '../../../../../../core/models/inventory-movement.models';
import { WarehouseStatusCode } from '../../../../../../core/models/warehouse.models';

export interface ProductConsolidatedStockDialogData {
  productId: string;
  productName?: string;
  productSku?: string;
}

@Component({
  selector: 'app-product-consolidated-stock-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule],
  templateUrl: './product-consolidated-stock-dialog.component.html',
  styleUrls: ['./product-consolidated-stock-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductConsolidatedStockDialogComponent implements OnInit {
  public readonly dialogRef = inject(MatDialogRef<ProductConsolidatedStockDialogComponent>);
  public readonly data = inject<ProductConsolidatedStockDialogData>(MAT_DIALOG_DATA);
  private readonly movementsService = inject(InventoryMovementsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  public readonly consolidated = signal<ProductConsolidatedStock | null>(null);
  public readonly isLoading = signal<boolean>(true);
  public readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.loadConsolidatedStock();
  }

  public loadConsolidatedStock(): void {
    if (!this.data?.productId) return;

    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.movementsService
      .getProductConsolidatedStock(this.data.productId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.consolidated.set(res);
          this.isLoading.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.isLoading.set(false);
          const msg = Array.isArray(err?.error?.message)
            ? err.error.message.join(' · ')
            : err?.error?.message ?? 'No se pudo cargar el stock consolidado del producto.';
          this.errorMessage.set(msg);
        },
      });
  }

  public getWarehouseStatusLabel(code: WarehouseStatusCode): string {
    switch (code) {
      case 'active':
        return 'Activo';
      case 'maintenance':
        return 'Mantenimiento';
      case 'inactive':
        return 'Inactivo';
      case 'closed':
        return 'Cerrado';
      default:
        return code;
    }
  }

  public navigateToLot(lotId: string): void {
    this.dialogRef.close();
    this.router.navigate(['/admin/inventory/lots', lotId]);
  }

  public onClose(): void {
    this.dialogRef.close();
  }
}
