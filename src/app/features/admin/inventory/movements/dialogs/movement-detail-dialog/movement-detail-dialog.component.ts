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
import { InventoryMovement } from '../../../../../../core/models/inventory-movement.models';

export interface MovementDetailDialogData {
  movementId: string;
  movement?: InventoryMovement;
}

@Component({
  selector: 'app-movement-detail-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule],
  templateUrl: './movement-detail-dialog.component.html',
  styleUrls: ['./movement-detail-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MovementDetailDialogComponent implements OnInit {
  public readonly dialogRef = inject(MatDialogRef<MovementDetailDialogComponent>);
  public readonly data = inject<MovementDetailDialogData>(MAT_DIALOG_DATA);
  private readonly movementsService = inject(InventoryMovementsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  public readonly movement = signal<InventoryMovement | null>(this.data?.movement ?? null);
  public readonly isLoading = signal<boolean>(!this.data?.movement);
  public readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.loadDetail();
  }

  public loadDetail(): void {
    const id = this.data?.movementId || this.data?.movement?.id;
    if (!id) return;

    if (!this.movement()) {
      this.isLoading.set(true);
    }
    this.errorMessage.set(null);

    this.movementsService
      .getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.movement.set(detail);
          this.isLoading.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.isLoading.set(false);
          if (!this.movement()) {
            const msg = Array.isArray(err?.error?.message)
              ? err.error.message.join(' · ')
              : err?.error?.message ?? 'No se pudo cargar el detalle del movimiento.';
            this.errorMessage.set(msg);
          }
        },
      });
  }

  public getReferenceLabel(referenceType: string | null): string {
    if (!referenceType) return 'Registro manual';
    const normalized = referenceType.toLowerCase();
    if (normalized === 'lot_initial') return 'Ingreso inicial de lote';
    if (normalized === 'manual') return 'Ajuste / movimiento manual';
    if (normalized === 'order') return 'Pedido / Venta';
    return referenceType;
  }

  public navigateToLot(lotId: string): void {
    this.dialogRef.close();
    this.router.navigate(['/admin/inventory/lots', lotId]);
  }

  public navigateToWarehouse(warehouseId: string): void {
    this.dialogRef.close();
    this.router.navigate(['/admin/inventory/warehouses', warehouseId]);
  }

  public onClose(): void {
    this.dialogRef.close();
  }
}
