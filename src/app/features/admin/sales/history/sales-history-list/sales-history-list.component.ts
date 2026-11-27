import {
  Component,
  OnInit,
  OnDestroy,
  DestroyRef,
  Injector,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { combineLatest, of } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../../core/directives/has-permission.directive';
import { SalesService } from '../../../../../core/services/sales/sales.service';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import { ProductsService } from '../../../../../core/services/products/products.service';
import {
  Sale,
  SaleListQuery,
  SaleStatus,
} from '../../../../../core/models/sale.models';
import {
  SalesChannel,
  SalesChannelVisual,
  getSalesChannelVisual,
} from '../../../../../core/models/sales-channel.models';
import { Warehouse } from '../../../../../core/models/warehouse.models';
import { ProductListItem } from '../../../../../core/models/product.models';
import {
  DataTableColumn,
  FilterSelect,
} from '../../../../../shared/models/data-table.models';
import {
  DataTableComponent,
  DataTableColumnDirective,
  ListFiltersComponent,
  PaginationComponent,
} from '../../../../../shared/components';
import { ListQueryState } from '../../../../../shared/utils/list-query-state';
import {
  DateRangeBarComponent,
  DateRangeValue,
} from '../../../inventory/movements/components/date-range-bar/date-range-bar.component';
import {
  SaleDetailDialogComponent,
  SaleEditDialogComponent,
  SaleVoidDialogComponent,
} from '../dialogs';

const DEFAULT_SALE_STATUSES: SaleStatus[] = [
  { id: 'registered', code: 'registered', name: 'Registrada' },
  { id: 'voided', code: 'voided', name: 'Anulada' },
];

@Component({
  selector: 'app-sales-history-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatTooltipModule,
    MatMenuModule,
    HasPermissionDirective,
    DataTableComponent,
    DataTableColumnDirective,
    ListFiltersComponent,
    PaginationComponent,
    DateRangeBarComponent,
  ],
  templateUrl: './sales-history-list.component.html',
  styleUrls: ['./sales-history-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesHistoryListComponent implements OnInit, OnDestroy {
  private readonly salesService = inject(SalesService);
  private readonly warehousesService = inject(WarehousesService);
  private readonly productsService = inject(ProductsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  public readonly queryState = new ListQueryState<SaleListQuery>(
    this.route,
    this.router,
    {
      defaultPage: 1,
      defaultPageSize: 20,
    }
  );

  // --- Signals de datos ---
  public readonly items = signal<Sale[]>([]);
  public readonly total = signal<number>(0);
  public readonly totalPages = signal<number>(1);
  public readonly isLoading = signal<boolean>(false);
  public readonly isExporting = signal<boolean>(false);
  public readonly exportingFormat = signal<'xlsx' | 'csv' | null>(null);
  public readonly errorMessage = signal<string | null>(null);

  // --- Catálogos para filtros ---
  public readonly channels = signal<SalesChannel[]>([]);
  public readonly warehouses = signal<Warehouse[]>([]);
  public readonly products = signal<ProductListItem[]>([]);
  public readonly statuses = signal<SaleStatus[]>(DEFAULT_SALE_STATUSES);

  private readonly reloadTrigger = signal<number>(0);

  // --- KPIs de página ---
  public readonly registeredPageCount = computed<number>(
    () => this.items().filter((s) => s.statusCode === 'registered').length
  );

  public readonly voidedPageCount = computed<number>(
    () => this.items().filter((s) => s.statusCode === 'voided').length
  );

  public readonly registeredPageTotal = computed<number>(() =>
    this.items()
      .filter((s) => s.statusCode === 'registered')
      .reduce((acc, s) => acc + (s.total ?? 0), 0)
  );

  public readonly dateFrom = computed<string | null>(() => {
    const val = this.queryState.filters()['dateFrom'];
    return typeof val === 'string' && val.trim() ? val : null;
  });

  public readonly dateTo = computed<string | null>(() => {
    const val = this.queryState.filters()['dateTo'];
    return typeof val === 'string' && val.trim() ? val : null;
  });

  public readonly selectFilters = computed<FilterSelect[]>(() => {
    const channelOptions = this.channels().map((ch) => ({
      value: ch.id,
      label: ch.isActive ? ch.name : `${ch.name} (Inactivo)`,
    }));

    const warehouseOptions = this.warehouses().map((w) => ({
      value: w.id,
      label: w.isMain ? `${w.name} (Principal)` : w.name,
    }));

    const statusOptions = this.statuses().map((st) => ({
      value: st.code,
      label: st.name,
    }));

    const productOptions = this.products().map((p) => ({
      value: p.id,
      label: `${p.sku} — ${p.name}`,
    }));

    return [
      {
        key: 'channelId',
        label: 'Canal',
        options: channelOptions,
        allowClear: true,
      },
      {
        key: 'warehouseId',
        label: 'Almacén',
        options: warehouseOptions,
        allowClear: true,
      },
      {
        key: 'statusCode',
        label: 'Estado',
        options: statusOptions,
        allowClear: true,
      },
      {
        key: 'productId',
        label: 'Producto',
        options: productOptions,
        allowClear: true,
      },
    ];
  });

  public readonly columns: DataTableColumn<Sale>[] = [
    { key: 'saleNumber', header: 'Folio / Fecha', width: '190px' },
    { key: 'channelCode', header: 'Canal', width: '150px' },
    { key: 'warehouseName', header: 'Almacén / Vendedor', width: '210px' },
    { key: 'itemsCount', header: 'Artículos', width: '130px', align: 'center' },
    { key: 'total', header: 'Total', width: '140px', align: 'right' },
    { key: 'statusCode', header: 'Estado', width: '130px', align: 'center' },
    { header: 'Acciones', width: '160px', align: 'right', stickyEnd: true },
  ];

  ngOnInit(): void {
    this.loadFilterCatalogs();

    const deepLinkSaleId =
      this.route.snapshot.queryParamMap?.get('saleId') ??
      this.route.snapshot.queryParams?.['saleId'];
    if (typeof deepLinkSaleId === 'string' && deepLinkSaleId.trim().length > 0) {
      this.openSaleDetailById(deepLinkSaleId.trim());
    }

    combineLatest([
      toObservable(this.queryState.state, { injector: this.injector }),
      toObservable(this.reloadTrigger, { injector: this.injector }),
    ])
      .pipe(
        tap(() => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap(([query]) =>
          this.salesService.list(query).pipe(
            catchError((err: HttpErrorResponse) => {
              this.errorMessage.set(
                this.extractErrorMessage(
                  err,
                  'Ocurrió un error al cargar el historial de ventas.'
                )
              );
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
    this.salesService
      .getChannels()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.channels.set(list),
        error: () => {},
      });

    this.salesService
      .listStatuses()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          if (list.length > 0) {
            this.statuses.set(list);
          }
        },
        error: () => {},
      });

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

  public getChannelVisual(code: string): SalesChannelVisual {
    return getSalesChannelVisual(code);
  }

  public onFilterChange(filters: Record<string, unknown>): void {
    this.queryState.updateFilters(filters);
  }

  public onDateRangeChange(range: DateRangeValue): void {
    this.queryState.updateFilters({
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

  public retry(): void {
    this.reloadTrigger.update((v) => v + 1);
  }

  public onOpenDetail(sale: Sale): void {
    this.dialog.open(SaleDetailDialogComponent, {
      width: '780px',
      maxWidth: '95vw',
      data: {
        saleId: sale.id,
        sale,
      },
    });
  }

  private openSaleDetailById(saleId: string): void {
    this.dialog.open(SaleDetailDialogComponent, {
      width: '780px',
      maxWidth: '95vw',
      data: { saleId },
    });
  }

  public onEditSale(sale: Sale): void {
    if (sale.statusCode !== 'registered') {
      return;
    }

    const activeChannels = this.channels().filter((c) => c.isActive || c.id === sale.channelId);
    const dialogRef = this.dialog.open(SaleEditDialogComponent, {
      width: '540px',
      maxWidth: '95vw',
      data: {
        sale,
        channels: activeChannels,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated: Sale | null) => {
        if (updated) {
          this.retry();
        }
      });
  }

  public onVoidSale(sale: Sale): void {
    if (sale.statusCode !== 'registered') {
      return;
    }

    const dialogRef = this.dialog.open(SaleVoidDialogComponent, {
      width: '540px',
      maxWidth: '95vw',
      data: { sale },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((voided: Sale | null) => {
        if (voided) {
          this.retry();
        }
      });
  }

  public onExport(format: 'xlsx' | 'csv' = 'xlsx'): void {
    if (this.isExporting()) return;

    this.isExporting.set(true);
    this.exportingFormat.set(format);

    this.salesService
      .exportSales(this.queryState.state(), format)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.isExporting.set(false);
          this.exportingFormat.set(null);
          this.salesService.triggerFileDownload(blob, filename);

          this.snackBar.open(
            `Historial de ventas exportado a ${format.toUpperCase()} exitosamente.`,
            'Cerrar',
            { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
        error: (err: HttpErrorResponse) => {
          this.isExporting.set(false);
          this.exportingFormat.set(null);

          this.snackBar.open(
            this.extractErrorMessage(err, 'No se pudo exportar el historial de ventas.'),
            'Cerrar',
            { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
      });
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    if (Array.isArray(err?.error?.message)) {
      return err.error.message.join(' · ');
    }
    return err?.error?.message ?? fallback;
  }
}
