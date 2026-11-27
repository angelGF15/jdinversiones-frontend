import {
  Component,
  OnInit,
  DestroyRef,
  inject,
  Injector,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatTooltipModule } from '@angular/material/tooltip';
import { combineLatest, of } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../../core/directives/has-permission.directive';
import { AuthState } from '../../../../../core/auth/auth.state';
import { LotsService } from '../../../../../core/services/lots/lots.service';
import { ProductsService } from '../../../../../core/services/products/products.service';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import { Lot, LotListQuery } from '../../../../../core/models/lot.models';
import { ProductListItem } from '../../../../../core/models/product.models';
import { Warehouse } from '../../../../../core/models/warehouse.models';
import {
  DataTableColumn,
  FilterSelect,
  FilterToggle,
} from '../../../../../shared/models/data-table.models';
import {
  DataTableComponent,
  DataTableColumnDirective,
  ListFiltersComponent,
  PaginationComponent,
} from '../../../../../shared/components';
import { ListQueryState } from '../../../../../shared/utils/list-query-state';

@Component({
  selector: 'app-lots-list',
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
  templateUrl: './lots-list.component.html',
  styleUrls: ['./lots-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LotsListComponent implements OnInit {
  private readonly lotsService = inject(LotsService);
  private readonly productsService = inject(ProductsService);
  private readonly warehousesService = inject(WarehousesService);
  private readonly authState = inject(AuthState);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  /** Gestor reactivo de estado de listado sincronizado con la URL (deep-linking). */
  public readonly queryState = new ListQueryState<LotListQuery>(this.route, this.router, {
    defaultPage: 1,
    defaultPageSize: 20,
  });

  private readonly reloadTrigger = signal<number>(0);

  // --- Signals de Datos ---
  public readonly items = signal<Lot[]>([]);
  public readonly total = signal<number>(0);
  public readonly totalPages = signal<number>(1);
  public readonly isLoading = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);

  // --- Catálogos para Filtros ---
  public readonly products = signal<ProductListItem[]>([]);
  public readonly warehouses = signal<Warehouse[]>([]);

  /** Indica si actualmente hay un filtro por almacén activo (ajusta el alcance de totalQuantityAvailable). */
  public readonly activeWarehouseFilter = computed<Warehouse | null>(() => {
    const whId = this.queryState.state().warehouseId;
    if (!whId) return null;
    return this.warehouses().find((w) => w.id === whId) ?? null;
  });

  public readonly isWarehouseFiltered = computed<boolean>(
    () => !!this.queryState.state().warehouseId
  );

  public readonly canViewMovements = computed<boolean>(() =>
    this.authState.hasPermission('INVENTORY_VIEW')
  );

  /** Selectores de Producto y Almacén para app-list-filters */
  public readonly selectFilters = computed<FilterSelect[]>(() => {
    const productOptions = this.products().map((p) => ({
      value: p.id,
      label: `${p.sku} — ${p.name}`,
    }));

    const warehouseOptions = this.warehouses().map((w) => ({
      value: w.id,
      label: w.isMain ? `${w.name} (Principal)` : w.name,
    }));

    return [
      {
        key: 'productId',
        label: 'Producto',
        options: productOptions,
        allowClear: true,
      },
      {
        key: 'warehouseId',
        label: 'Almacén',
        options: warehouseOptions,
        allowClear: true,
      },
    ];
  });

  public readonly toggleFilters: FilterToggle[] = [
    { key: 'hasStock', label: 'Solo con existencias' },
  ];

  public readonly columns = computed<DataTableColumn<Lot>[]>(() => [
    { key: 'lotNumber', header: 'N.º Lote', width: '165px' },
    { key: 'productName', header: 'Producto', width: '260px' },
    { key: 'costPrice', header: 'Costo Unit.', width: '150px', align: 'right' },
    { key: 'manufacturingDate', header: 'Fabricación', width: '130px', align: 'center' },
    {
      key: 'totalQuantityAvailable',
      header: this.isWarehouseFiltered() ? 'Disp. (Almacén)' : 'Disponible',
      width: '150px',
      align: 'right',
    },
    { key: 'warehousesCount', header: 'Almacenes', width: '115px', align: 'center' },
    { key: 'movementsCount', header: 'Movimientos', width: '125px', align: 'center' },
    { header: 'Acciones', width: '145px', align: 'right', stickyEnd: true },
  ]);

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.queryState.destroy());
    this.loadFilterCatalogs();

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
          this.lotsService.list(query).pipe(
            catchError((err: HttpErrorResponse) => {
              const msg = Array.isArray(err.error?.message)
                ? err.error.message.join(' · ')
                : err.error?.message ?? 'Ocurrió un error al cargar el listado de lotes.';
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

  private loadFilterCatalogs(): void {
    this.productsService
      .list({ page: 1, limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.products.set(res.items || []),
        error: () => {},
      });

    this.warehousesService
      .list({ page: 1, limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.warehouses.set(res.items || []),
        error: () => {},
      });
  }

  public onFilterChange(filters: Record<string, unknown>): void {
    const normalized: Record<string, unknown> = {
      ...filters,
      hasStock: filters['hasStock'] === true ? true : null,
    };
    this.queryState.updateFilters(normalized);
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

  /**
   * Formatea fechas YYYY-MM-DD sin desfase por zona horaria (UTC vs local).
   */
  public formatDateOnly(dateStr: string | null): string {
    if (!dateStr) return '—';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
    if (match) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
    return dateStr;
  }
}
