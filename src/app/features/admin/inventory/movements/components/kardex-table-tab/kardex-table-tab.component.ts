import {
  Component,
  OnInit,
  OnDestroy,
  DestroyRef,
  Injector,
  PLATFORM_ID,
  inject,
  signal,
  computed,
  output,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Observable, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../../../core/directives/has-permission.directive';
import { InventoryMovementsService } from '../../../../../../core/services/inventory-movements/inventory-movements.service';
import { WarehousesService } from '../../../../../../core/services/warehouses/warehouses.service';
import { ProductsService } from '../../../../../../core/services/products/products.service';
import { LotsService } from '../../../../../../core/services/lots/lots.service';
import {
  InventoryMovement,
  InventoryMovementListQuery,
  MovementType,
} from '../../../../../../core/models/inventory-movement.models';
import { Warehouse } from '../../../../../../core/models/warehouse.models';
import { ProductListItem } from '../../../../../../core/models/product.models';
import { Lot } from '../../../../../../core/models/lot.models';
import {
  DataTableColumn,
  FilterSelect,
} from '../../../../../../shared/models/data-table.models';
import {
  DataTableComponent,
  DataTableColumnDirective,
  ListFiltersComponent,
  PaginationComponent,
} from '../../../../../../shared/components';
import { ListQueryState } from '../../../../../../shared/utils/list-query-state';
import {
  DateRangeBarComponent,
  DateRangeValue,
} from '../date-range-bar/date-range-bar.component';
import {
  MovementCreateDialogComponent,
  MovementDetailDialogComponent,
} from '../../dialogs';

@Component({
  selector: 'app-kardex-table-tab',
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
    DateRangeBarComponent,
  ],
  templateUrl: './kardex-table-tab.component.html',
  styleUrls: ['./kardex-table-tab.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KardexTableTabComponent implements OnInit, OnDestroy {
  private readonly movementsService = inject(InventoryMovementsService);
  private readonly warehousesService = inject(WarehousesService);
  private readonly productsService = inject(ProductsService);
  private readonly lotsService = inject(LotsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly platformId = inject(PLATFORM_ID);

  public readonly movementCreated = output<InventoryMovement>();
  public readonly exportingChange = output<{
    isExporting: boolean;
    format: 'xlsx' | 'csv' | null;
  }>();

  public readonly queryState = new ListQueryState<InventoryMovementListQuery>(
    this.route,
    this.router,
    {
      defaultPage: 1,
      defaultPageSize: 20,
      defaultFilters: { tab: 'kardex' } as Partial<InventoryMovementListQuery>,
    }
  );

  private readonly refreshTick = signal<number>(0);
  private readonly queryRequest = computed(() => ({
    query: this.queryState.state(),
    tick: this.refreshTick(),
  }));

  // --- Señales de Datos ---
  public readonly items = signal<InventoryMovement[]>([]);
  public readonly total = signal<number>(0);
  public readonly totalPages = signal<number>(1);
  public readonly isLoading = signal<boolean>(false);
  public readonly isExporting = signal<boolean>(false);
  public readonly exportingFormat = signal<'xlsx' | 'csv' | null>(null);
  public readonly errorMessage = signal<string | null>(null);

  // --- Catálogos para filtros ---
  public readonly warehouses = signal<Warehouse[]>([]);
  public readonly products = signal<ProductListItem[]>([]);
  public readonly lots = signal<Lot[]>([]);
  public readonly movementTypes = signal<MovementType[]>([
    { id: 'entrada', name: 'Entrada' },
    { id: 'salida', name: 'Salida' },
    { id: 'ajuste', name: 'Ajuste' },
  ]);

  private lastLoadedProductId: string | null | undefined = undefined;

  public readonly dateFrom = computed<string | null>(() => {
    const val = this.queryState.filters()['dateFrom'];
    return typeof val === 'string' && val.trim() ? val : null;
  });

  public readonly dateTo = computed<string | null>(() => {
    const val = this.queryState.filters()['dateTo'];
    return typeof val === 'string' && val.trim() ? val : null;
  });

  public readonly selectFilters = computed<FilterSelect[]>(() => {
    const warehouseOptions = this.warehouses().map((w) => ({
      value: w.id,
      label: w.isMain ? `${w.name} (Principal)` : w.name,
    }));

    const productOptions = this.products().map((p) => ({
      value: p.id,
      label: `${p.sku} — ${p.name}`,
    }));

    const lotOptions = this.lots().map((l) => ({
      value: l.id,
      label: `${l.lotNumber} (${l.productSku})`,
    }));

    const typeOptions = this.movementTypes().map((t) => ({
      value: t.name,
      label: t.name,
    }));

    return [
      {
        key: 'warehouseId',
        label: 'Almacén',
        options: warehouseOptions,
        allowClear: true,
      },
      {
        key: 'productId',
        label: 'Producto',
        options: productOptions,
        allowClear: true,
      },
      {
        key: 'lotId',
        label: 'Lote',
        options: lotOptions,
        allowClear: true,
      },
      {
        key: 'movementTypeName',
        label: 'Tipo',
        options: typeOptions,
        allowClear: true,
      },
    ];
  });

  public readonly columns: DataTableColumn<InventoryMovement>[] = [
    { key: 'createdAt', header: 'Fecha y Hora', width: '150px' },
    { key: 'warehouseName', header: 'Almacén', width: '160px' },
    { key: 'productName', header: 'Producto / Lote', width: '250px' },
    { key: 'movementTypeName', header: 'Tipo', width: '115px', align: 'center' },
    { key: 'balanceBefore', header: 'Saldo Ant.', width: '100px', align: 'right' },
    { key: 'signedDelta', header: 'Variación', width: '105px', align: 'right' },
    { key: 'balanceAfter', header: 'Saldo Final', width: '105px', align: 'right' },
    { key: 'reason', header: 'Motivo', width: '220px' },
    { key: 'userFullName', header: 'Responsable', width: '160px' },
    { header: 'Acciones', width: '80px', align: 'right', stickyEnd: true },
  ];

  ngOnInit(): void {
    this.loadFilterCatalogs();

    toObservable(this.queryRequest, { injector: this.injector })
      .pipe(
        tap(({ query }) => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
          this.syncLotsCatalog(query.productId ?? null);
        }),
        switchMap(({ query }) =>
          this.movementsService.list(query).pipe(
            catchError((err: HttpErrorResponse) => {
              const msg = Array.isArray(err?.error?.message)
                ? err.error.message.join(' · ')
                : err?.error?.message ?? 'Ocurrió un error al cargar el Kardex de movimientos.';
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

    this.movementsService
      .listTypes()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (types) => {
          if (types.length > 0) {
            this.movementTypes.set(types);
          }
        },
        error: () => {},
      });
  }

  private syncLotsCatalog(productId: string | null): void {
    const normalized = productId || null;
    if (this.lastLoadedProductId === normalized) return;
    this.lastLoadedProductId = normalized;

    const req$: Observable<Lot[]> = normalized
      ? this.lotsService.listByProduct(normalized)
      : this.lotsService.list({ page: 1, limit: 100 }).pipe(map((res) => res.items));

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (list: Lot[]) => {
        this.lots.set(list);
      },
      error: () => {},
    });
  }

  public onFilterChange(filters: Record<string, unknown>): void {
    const currentProductId = this.queryState.filters()['productId'] ?? null;
    const nextProductId = filters['productId'] ?? null;
    const nextFilters: Record<string, unknown> = {
      ...filters,
      tab: 'kardex',
    };

    if (currentProductId !== nextProductId) {
      nextFilters['lotId'] = null;
    }

    this.queryState.updateFilters(nextFilters);
  }

  public onDateRangeChange(range: DateRangeValue): void {
    this.queryState.updateFilters({
      tab: 'kardex',
      dateFrom: range.dateFrom,
      dateTo: range.dateTo,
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

  public onOpenDetail(movement: InventoryMovement): void {
    this.dialog.open(MovementDetailDialogComponent, {
      width: '640px',
      maxWidth: '95vw',
      data: {
        movementId: movement.id,
        movement,
      },
    });
  }

  public onOpenCreateDialog(): void {
    const filters = this.queryState.filters();
    const dialogRef = this.dialog.open(MovementCreateDialogComponent, {
      width: '680px',
      maxWidth: '95vw',
      data: {
        warehouseId: typeof filters['warehouseId'] === 'string' ? filters['warehouseId'] : undefined,
        productId: typeof filters['productId'] === 'string' ? filters['productId'] : undefined,
        lotId: typeof filters['lotId'] === 'string' ? filters['lotId'] : undefined,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((created?: InventoryMovement | null) => {
        if (!created) return;
        this.reload();
        this.movementCreated.emit(created);
      });
  }

  public onExport(format: 'xlsx' | 'csv' = 'xlsx'): void {
    if (this.isExporting()) return;

    this.isExporting.set(true);
    this.exportingFormat.set(format);
    this.exportingChange.emit({ isExporting: true, format });

    this.movementsService
      .export(this.queryState.state(), format)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.isExporting.set(false);
          this.exportingFormat.set(null);
          this.exportingChange.emit({ isExporting: false, format: null });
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
          this.exportingChange.emit({ isExporting: false, format: null });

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

  /**
   * Descarga el archivo Blob de forma segura para SSR (solo en navegador).
   */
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
