import {
  Component,
  OnInit,
  OnDestroy,
  DestroyRef,
  Injector,
  inject,
  signal,
  computed,
  output,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { of } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../../../core/directives/has-permission.directive';
import { InventoryMovementsService } from '../../../../../../core/services/inventory-movements/inventory-movements.service';
import { WarehousesService } from '../../../../../../core/services/warehouses/warehouses.service';
import { ProductsService } from '../../../../../../core/services/products/products.service';
import {
  InventoryMovement,
  InventoryStockItem,
  InventoryStockListQuery,
} from '../../../../../../core/models/inventory-movement.models';
import { Warehouse, WarehouseStatusCode } from '../../../../../../core/models/warehouse.models';
import { ProductListItem } from '../../../../../../core/models/product.models';
import {
  DataTableColumn,
  FilterSelect,
  FilterToggle,
} from '../../../../../../shared/models/data-table.models';
import {
  DataTableComponent,
  DataTableColumnDirective,
  ListFiltersComponent,
  PaginationComponent,
} from '../../../../../../shared/components';
import { ListQueryState } from '../../../../../../shared/utils/list-query-state';
import {
  MinStockAlertDialogComponent,
  MovementCreateDialogComponent,
  ProductConsolidatedStockDialogComponent,
} from '../../dialogs';

@Component({
  selector: 'app-stock-balances-tab',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatTooltipModule,
    HasPermissionDirective,
    DataTableComponent,
    DataTableColumnDirective,
    ListFiltersComponent,
    PaginationComponent,
  ],
  templateUrl: './stock-balances-tab.component.html',
  styleUrls: ['./stock-balances-tab.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockBalancesTabComponent implements OnInit, OnDestroy {
  private readonly movementsService = inject(InventoryMovementsService);
  private readonly warehousesService = inject(WarehousesService);
  private readonly productsService = inject(ProductsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);

  public readonly stockMutated = output<void>();

  public readonly queryState = new ListQueryState<InventoryStockListQuery>(
    this.route,
    this.router,
    {
      defaultPage: 1,
      defaultPageSize: 20,
      defaultFilters: { tab: 'stock' } as Partial<InventoryStockListQuery>,
    }
  );

  private readonly refreshTick = signal<number>(0);
  private readonly queryRequest = computed(() => ({
    query: this.queryState.state(),
    tick: this.refreshTick(),
  }));

  // --- Señales de Datos ---
  public readonly items = signal<InventoryStockItem[]>([]);
  public readonly total = signal<number>(0);
  public readonly totalPages = signal<number>(1);
  public readonly isLoading = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);

  // --- Catálogos ---
  public readonly warehouses = signal<Warehouse[]>([]);
  public readonly products = signal<ProductListItem[]>([]);

  public readonly selectFilters = computed<FilterSelect[]>(() => [
    {
      key: 'warehouseId',
      label: 'Almacén',
      options: this.warehouses().map((w) => ({
        value: w.id,
        label: w.isMain ? `${w.name} (Principal)` : w.name,
      })),
      allowClear: true,
    },
    {
      key: 'productId',
      label: 'Producto',
      options: this.products().map((p) => ({
        value: p.id,
        label: `${p.sku} — ${p.name}`,
      })),
      allowClear: true,
    },
  ]);

  public readonly toggleFilters: FilterToggle[] = [
    { key: 'lowStockOnly', label: 'Solo stock bajo' },
  ];

  public readonly columns: DataTableColumn<InventoryStockItem>[] = [
    { key: 'productName', header: 'Producto', width: '250px' },
    { key: 'lotNumber', header: 'Lote', width: '150px' },
    { key: 'warehouseName', header: 'Almacén', width: '185px' },
    { key: 'quantityAvailable', header: 'Disponible', width: '115px', align: 'right' },
    { key: 'quantityReserved', header: 'Reservado', width: '110px', align: 'right' },
    { key: 'minStockAlert', header: 'Alerta Mín.', width: '120px', align: 'center' },
    { key: 'status', header: 'Estado', width: '120px', align: 'center' },
    { header: 'Acciones', width: '150px', align: 'right', stickyEnd: true },
  ];

  public readonly trackStockRow = (_index: number, item: InventoryStockItem): string =>
    `${item.lotId}-${item.warehouseId}`;

  ngOnInit(): void {
    this.loadFilterCatalogs();

    toObservable(this.queryRequest, { injector: this.injector })
      .pipe(
        tap(() => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap(({ query }) =>
          this.movementsService.listStock(query).pipe(
            catchError((err: HttpErrorResponse) => {
              const msg = Array.isArray(err?.error?.message)
                ? err.error.message.join(' · ')
                : err?.error?.message ?? 'Ocurrió un error al cargar las existencias actuales.';
              this.errorMessage.set(msg);
              return of(null);
            })
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((res) => {
        this.isLoading.set(false);
        if (res) {
          this.items.set(res.items);
          this.total.set(res.total);
          this.totalPages.set(res.totalPages);
        }
      });
  }

  ngOnDestroy(): void {
    this.queryState.destroy();
  }

  private loadFilterCatalogs(): void {
    this.warehousesService
      .list({ page: 1, limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.warehouses.set(res.items),
        error: () => {},
      });

    this.productsService
      .list({ page: 1, limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.products.set(res.items),
        error: () => {},
      });
  }

  public onFilterChange(filters: Record<string, unknown>): void {
    this.queryState.updateFilters({
      ...filters,
      tab: 'stock',
    });
  }

  public onPageChange(page: number): void {
    this.queryState.setPage(page);
  }

  public onPageSizeChange(size: number): void {
    this.queryState.setSize(size);
  }

  public reload(): void {
    this.refreshTick.update((n) => n + 1);
  }

  public retry(): void {
    this.reload();
  }

  public isWarehouseActive(item: InventoryStockItem): boolean {
    return item.warehouseStatusCode === 'active';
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

  public onOpenAdjustStock(item: InventoryStockItem): void {
    if (!this.isWarehouseActive(item)) return;

    const dialogRef = this.dialog.open(MovementCreateDialogComponent, {
      width: '680px',
      maxWidth: '95vw',
      data: {
        lotId: item.lotId,
        warehouseId: item.warehouseId,
        productId: item.productId,
        currentBalance: item.quantityAvailable,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((created?: InventoryMovement | null) => {
        if (!created) return;
        this.reload();
        this.stockMutated.emit();
      });
  }

  public onOpenMinStockAlert(item: InventoryStockItem): void {
    const dialogRef = this.dialog.open(MinStockAlertDialogComponent, {
      width: '460px',
      maxWidth: '95vw',
      data: { stockItem: item },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated?: InventoryStockItem | null) => {
        if (!updated) return;
        this.items.update((rows) =>
          rows.map((r) =>
            r.lotId === updated.lotId && r.warehouseId === updated.warehouseId
              ? updated
              : r
          )
        );
        this.stockMutated.emit();
      });
  }

  public onOpenConsolidatedStock(item: InventoryStockItem): void {
    this.dialog.open(ProductConsolidatedStockDialogComponent, {
      width: '760px',
      maxWidth: '95vw',
      data: {
        productId: item.productId,
        productName: item.productName,
        productSku: item.productSku,
      },
    });
  }
}
