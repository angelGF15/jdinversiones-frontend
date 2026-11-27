import {
  Component,
  OnInit,
  DestroyRef,
  PLATFORM_ID,
  inject,
  signal,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatMenuModule } from '@angular/material/menu';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../../core/directives/has-permission.directive';
import { InventoryMovementsService } from '../../../../../core/services/inventory-movements/inventory-movements.service';
import { InventoryMovement } from '../../../../../core/models/inventory-movement.models';
import { KardexTableTabComponent } from '../components/kardex-table-tab/kardex-table-tab.component';
import { StockBalancesTabComponent } from '../components/stock-balances-tab/stock-balances-tab.component';
import { MovementCreateDialogComponent } from '../dialogs';

export type MovementsTabKey = 'kardex' | 'stock';

@Component({
  selector: 'app-movements-page',
  standalone: true,
  imports: [
    CommonModule,
    MatMenuModule,
    HasPermissionDirective,
    KardexTableTabComponent,
    StockBalancesTabComponent,
  ],
  templateUrl: './movements-page.component.html',
  styleUrls: ['./movements-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MovementsPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly movementsService = inject(InventoryMovementsService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);

  public readonly kardexTab = viewChild(KardexTableTabComponent);
  public readonly stockTab = viewChild(StockBalancesTabComponent);

  public readonly activeTab = signal<MovementsTabKey>(
    this.parseTab(this.route.snapshot.queryParams['tab'])
  );
  public readonly lowStockCount = signal<number>(0);
  public readonly isExporting = signal<boolean>(false);
  public readonly exportingFormat = signal<'xlsx' | 'csv' | null>(null);

  ngOnInit(): void {
    this.route.queryParams
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const parsed = this.parseTab(params['tab']);
        if (this.activeTab() !== parsed) {
          this.activeTab.set(parsed);
        }
      });

    this.refreshLowStockCount();
  }

  private parseTab(raw: unknown): MovementsTabKey {
    return raw === 'stock' ? 'stock' : 'kardex';
  }

  public selectTab(tab: MovementsTabKey): void {
    if (this.activeTab() === tab) return;

    this.activeTab.set(tab);

    // Al cambiar de pestaña conservamos los filtros compartidos (warehouseId, productId, lotId)
    // y limpiamos los filtros exclusivos de la otra pestaña + reseteamos página a 1.
    const queryParams: Record<string, string | number | null> =
      tab === 'kardex'
        ? {
            tab: 'kardex',
            page: 1,
            lowStockOnly: null,
          }
        : {
            tab: 'stock',
            page: 1,
            movementTypeName: null,
            movementTypeId: null,
            dateFrom: null,
            dateTo: null,
            userId: null,
          };

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  public refreshLowStockCount(): void {
    this.movementsService
      .listStock({ lowStockOnly: true, page: 1, limit: 1 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.lowStockCount.set(res.total),
        error: () => {},
      });
  }

  public onOpenCreateDialog(): void {
    const params = this.route.snapshot.queryParams;
    const dialogRef = this.dialog.open(MovementCreateDialogComponent, {
      width: '680px',
      maxWidth: '95vw',
      data: {
        warehouseId: typeof params['warehouseId'] === 'string' ? params['warehouseId'] : undefined,
        productId: typeof params['productId'] === 'string' ? params['productId'] : undefined,
        lotId: typeof params['lotId'] === 'string' ? params['lotId'] : undefined,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((created?: InventoryMovement | null) => {
        if (!created) return;
        this.kardexTab()?.reload();
        this.stockTab()?.reload();
        this.refreshLowStockCount();
      });
  }

  public onChildMovementCreated(): void {
    this.refreshLowStockCount();
  }

  public onChildStockMutated(): void {
    this.refreshLowStockCount();
  }

  public onExport(format: 'xlsx' | 'csv' = 'xlsx'): void {
    if (this.isExporting()) return;

    const child = this.kardexTab();
    if (child) {
      child.onExport(format);
      return;
    }

    this.isExporting.set(true);
    this.exportingFormat.set(format);

    const params = this.route.snapshot.queryParams;
    this.movementsService
      .export(
        {
          search: params['search'] ?? undefined,
          productId: params['productId'] ?? undefined,
          warehouseId: params['warehouseId'] ?? undefined,
          lotId: params['lotId'] ?? undefined,
          movementTypeName: params['movementTypeName'] ?? undefined,
          dateFrom: params['dateFrom'] ?? undefined,
          dateTo: params['dateTo'] ?? undefined,
        },
        format
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.isExporting.set(false);
          this.exportingFormat.set(null);
          this.triggerFileDownload(blob, filename);
          this.snackBar.open(
            `Kardex exportado a ${format.toUpperCase()} exitosamente`,
            'Cerrar',
            {
              duration: 4000,
              horizontalPosition: 'right',
              verticalPosition: 'top',
            }
          );
        },
        error: (err: HttpErrorResponse) => {
          this.isExporting.set(false);
          this.exportingFormat.set(null);
          const msg = Array.isArray(err?.error?.message)
            ? err.error.message.join(' · ')
            : err?.error?.message ?? 'No se pudo exportar el Kardex de movimientos.';
          this.snackBar.open(msg, 'Cerrar', {
            duration: 5000,
            horizontalPosition: 'right',
            verticalPosition: 'top',
          });
        },
      });
  }

  public onKardexExportingChange(state: {
    isExporting: boolean;
    format: 'xlsx' | 'csv' | null;
  }): void {
    this.isExporting.set(state.isExporting);
    this.exportingFormat.set(state.format);
  }

  public triggerFileDownload(blob: Blob, filename: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (typeof window === 'undefined' || !window.URL?.createObjectURL) return;

    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.URL.revokeObjectURL(url);
  }
}
