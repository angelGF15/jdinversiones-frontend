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
import { FormsModule } from '@angular/forms';
import { RouterModule, ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../../core/directives/has-permission.directive';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import {
  Warehouse,
  WarehouseInventoryItem,
  WarehouseStatusCode,
} from '../../../../../core/models/warehouse.models';
import { ConfirmDialogComponent } from '../../../../../shared/components';
import {
  WarehouseFormDialogComponent,
  WarehouseStatusDialogComponent,
} from '../dialogs';

@Component({
  selector: 'app-warehouse-detail',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatTooltipModule,
    HasPermissionDirective,
  ],
  templateUrl: './warehouse-detail.component.html',
  styleUrls: ['./warehouse-detail.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WarehouseDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly warehousesService = inject(WarehousesService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly warehouse = signal<Warehouse | null>(null);
  public readonly isLoading = signal<boolean>(true);
  public readonly errorMessage = signal<string | null>(null);
  public readonly isNotFound = signal<boolean>(false);

  // Filtros locales sobre inventory[]
  public readonly localSearch = signal<string>('');
  public readonly lowStockOnly = signal<boolean>(false);

  public readonly inventoryItems = computed<WarehouseInventoryItem[]>(
    () => this.warehouse()?.inventory ?? []
  );

  public readonly lowStockCount = computed<number>(
    () =>
      this.inventoryItems().filter(
        (item) => item.isLowStock || item.quantityAvailable === 0
      ).length
  );

  public readonly filteredInventory = computed<WarehouseInventoryItem[]>(() => {
    const term = this.localSearch().trim().toLowerCase();
    const onlyLow = this.lowStockOnly();

    return this.inventoryItems().filter((item) => {
      if (onlyLow && !item.isLowStock && item.quantityAvailable > 0) {
        return false;
      }

      if (!term) return true;

      return (
        item.productName.toLowerCase().includes(term) ||
        item.productSku.toLowerCase().includes(term) ||
        item.lotNumber.toLowerCase().includes(term)
      );
    });
  });

  private warehouseId = '';

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('id');
      if (id) {
        this.warehouseId = id;
        this.loadWarehouse(id);
      }
    });
  }

  public loadWarehouse(id: string = this.warehouseId): void {
    if (!id) return;
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.isNotFound.set(false);

    this.warehousesService
      .getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (wh) => {
          this.warehouse.set(wh);
          this.isLoading.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.isLoading.set(false);
          if (err.status === 404) {
            this.isNotFound.set(true);
          }
          const msg = Array.isArray(err?.error?.message)
            ? err.error.message.join(' · ')
            : err?.error?.message ?? 'No se pudo cargar el detalle del almacén.';
          this.errorMessage.set(msg);
        },
      });
  }

  public onEditWarehouse(): void {
    const wh = this.warehouse();
    if (!wh) return;

    const dialogRef = this.dialog.open(WarehouseFormDialogComponent, {
      width: '520px',
      data: {
        mode: 'edit',
        warehouse: wh,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved: Warehouse | null) => {
        if (saved) {
          this.loadWarehouse();
        }
      });
  }

  public onChangeStatus(): void {
    const wh = this.warehouse();
    if (!wh || wh.isMain) return;

    const dialogRef = this.dialog.open(WarehouseStatusDialogComponent, {
      width: '520px',
      data: {
        warehouse: wh,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated: Warehouse | null) => {
        if (updated) {
          this.loadWarehouse();
        }
      });
  }

  public onSetMain(): void {
    const wh = this.warehouse();
    if (!wh || wh.isMain || wh.statusCode !== 'active') return;

    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      width: '460px',
      data: {
        title: 'Designar almacén principal',
        message: `¿Deseas designar "${wh.name}" como el almacén principal predeterminado?`,
        confirmText: 'Designar principal',
        cancelText: 'Cancelar',
        icon: 'star',
        isDestructive: false,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (!confirmed) return;

        this.warehousesService
          .setMain(wh.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (updated) => {
              this.snackBar.open(
                `"${updated.name}" designado como almacén principal.`,
                'Cerrar',
                { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
              );
              this.loadWarehouse();
            },
            error: (err: HttpErrorResponse) => {
              const msg = Array.isArray(err?.error?.message)
                ? err.error.message.join(' · ')
                : err?.error?.message ?? 'No se pudo designar como principal.';
              this.snackBar.open(msg, 'Cerrar', {
                duration: 5000,
                horizontalPosition: 'right',
                verticalPosition: 'top',
              });
            },
          });
      });
  }

  public getStatusLabel(code: WarehouseStatusCode | string, fallback?: string): string {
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
        return fallback ?? code;
    }
  }
}
