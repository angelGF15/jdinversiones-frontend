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
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { of, combineLatest } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../../core/directives/has-permission.directive';
import { AuthState } from '../../../../../core/auth/auth.state';
import { WarehousesService } from '../../../../../core/services/warehouses/warehouses.service';
import {
  Warehouse,
  WarehouseStatus,
  WarehouseStatusCode,
  WarehouseListQuery,
} from '../../../../../core/models/warehouse.models';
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
  ConfirmDialogComponent,
} from '../../../../../shared/components';
import { ListQueryState } from '../../../../../shared/utils/list-query-state';
import {
  WarehouseFormDialogComponent,
  WarehouseStatusDialogComponent,
} from '../dialogs';

@Component({
  selector: 'app-warehouses-list',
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
  templateUrl: './warehouses-list.component.html',
  styleUrls: ['./warehouses-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WarehousesListComponent implements OnInit {
  private readonly warehousesService = inject(WarehousesService);
  private readonly authState = inject(AuthState);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  public readonly queryState = new ListQueryState<WarehouseListQuery>(this.route, this.router, {
    defaultPage: 1,
    defaultPageSize: 20,
  });

  // --- Signals de Estado ---
  public readonly items = signal<Warehouse[]>([]);
  public readonly total = signal<number>(0);
  public readonly totalPages = signal<number>(1);
  public readonly isLoading = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);
  public readonly statuses = signal<WarehouseStatus[]>([]);

  private readonly reloadTrigger = signal<number>(0);

  // --- KPIs Computados ---
  public readonly mainWarehouse = computed<Warehouse | null>(
    () => this.items().find((w) => w.isMain) ?? null
  );

  public readonly totalUnitsAvailable = computed<number>(() =>
    this.items().reduce((acc, w) => acc + (w.totalUnitsAvailable ?? 0), 0)
  );

  public readonly totalUnitsReserved = computed<number>(() =>
    this.items().reduce((acc, w) => acc + (w.totalUnitsReserved ?? 0), 0)
  );

  // --- Filtros ---
  public readonly selectFilters = computed<FilterSelect[]>(() => {
    const statusOptions = this.statuses().map((s) => ({
      value: s.code,
      label: this.getStatusLabel(s.code, s.name),
    }));

    return [
      {
        key: 'statusCode',
        label: 'Estado',
        options: statusOptions,
        allowClear: true,
      },
    ];
  });

  public readonly toggleFilters: FilterToggle[] = [
    { key: 'isMain', label: 'Solo principal' },
  ];

  public readonly columns: DataTableColumn<Warehouse>[] = [
    { key: 'name', header: 'Almacén', width: '250px' },
    { key: 'address', header: 'Dirección', width: '240px' },
    { key: 'statusCode', header: 'Estado', width: '140px', align: 'center' },
    { key: 'productsWithStockCount', header: 'Productos', width: '120px', align: 'center' },
    { key: 'totalUnitsAvailable', header: 'Disponibles', width: '130px', align: 'right' },
    { key: 'totalUnitsReserved', header: 'Reservadas', width: '130px', align: 'right' },
    { header: 'Acciones', width: '210px', align: 'right', stickyEnd: true },
  ];

  ngOnInit(): void {
    this.loadStatuses();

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
          this.warehousesService.list(query).pipe(
            catchError((err: HttpErrorResponse) => {
              this.errorMessage.set(
                this.extractErrorMessage(err, 'Ocurrió un error al cargar el listado de almacenes.')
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

  private loadStatuses(): void {
    this.warehousesService
      .listStatuses()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (statuses) => this.statuses.set(statuses),
        error: () => {},
      });
  }

  public onFilterChange(filters: Record<string, unknown>): void {
    const normalized: Record<string, unknown> = {
      ...filters,
      isMain: filters['isMain'] === true ? true : null,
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

  public onNewWarehouse(): void {
    const hasFilters = Object.keys(this.queryState.filters()).length > 0;
    const dialogRef = this.dialog.open(WarehouseFormDialogComponent, {
      width: '520px',
      data: {
        mode: 'create',
        statuses: this.statuses(),
        isFirstWarehouse: this.total() === 0 && !hasFilters,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved: Warehouse | null) => {
        if (saved) {
          this.retry();
        }
      });
  }

  public onEditWarehouse(warehouse: Warehouse): void {
    const dialogRef = this.dialog.open(WarehouseFormDialogComponent, {
      width: '520px',
      data: {
        mode: 'edit',
        warehouse,
        statuses: this.statuses(),
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved: Warehouse | null) => {
        if (saved) {
          this.retry();
        }
      });
  }

  public onSetMain(warehouse: Warehouse): void {
    if (warehouse.isMain || warehouse.statusCode !== 'active') {
      return;
    }

    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      width: '460px',
      data: {
        title: 'Designar almacén principal',
        message: `¿Deseas designar "${warehouse.name}" como el almacén principal de la tienda? El almacén principal anterior pasará a ser secundario automáticamente.`,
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
          .setMain(warehouse.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (updated) => {
              this.snackBar.open(
                `"${updated.name}" es ahora el almacén principal.`,
                'Cerrar',
                { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
              );
              this.retry();
            },
            error: (err: HttpErrorResponse) => {
              this.snackBar.open(
                this.extractErrorMessage(err, 'No se pudo designar el almacén principal.'),
                'Cerrar',
                { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
              );
            },
          });
      });
  }

  public onChangeStatus(warehouse: Warehouse): void {
    if (warehouse.isMain) {
      return;
    }

    const dialogRef = this.dialog.open(WarehouseStatusDialogComponent, {
      width: '520px',
      data: {
        warehouse,
        statuses: this.statuses(),
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated: Warehouse | null) => {
        if (updated) {
          this.items.update((list) =>
            list.map((item) => (item.id === updated.id ? updated : item))
          );
        }
      });
  }

  public onDeleteWarehouse(warehouse: Warehouse): void {
    if (warehouse.isMain) {
      return;
    }

    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      width: '460px',
      data: {
        title: 'Eliminar almacén',
        message: `¿Estás seguro de eliminar físicamente el almacén "${warehouse.name}"? Esta acción no se puede deshacer.`,
        confirmText: 'Eliminar',
        cancelText: 'Cancelar',
        icon: 'delete_forever',
        isDestructive: true,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (!confirmed) return;

        this.warehousesService
          .remove(warehouse.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.snackBar.open(
                `Almacén "${warehouse.name}" eliminado exitosamente.`,
                'Cerrar',
                { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
              );
              this.retry();
            },
            error: (err: HttpErrorResponse) => {
              const msg = this.extractErrorMessage(err, 'No se pudo eliminar el almacén.');
              if (err.status === 409) {
                const totalStock =
                  (warehouse.totalUnitsAvailable ?? 0) + (warehouse.totalUnitsReserved ?? 0);
                const canOfferClose =
                  this.authState.hasPermission('WAREHOUSE_EDIT') && totalStock === 0;

                if (canOfferClose) {
                  const conflictRef = this.dialog.open(ConfirmDialogComponent, {
                    width: '480px',
                    data: {
                      title: 'No se puede eliminar el almacén',
                      message: `${msg}\n\nAl tener historial previo, puedes darlo de baja lógica cambiando su estado a "Cerrado".`,
                      confirmText: 'Cambiar estado a Cerrado',
                      cancelText: 'Cerrar',
                      icon: 'warning',
                      isDestructive: false,
                    },
                  });

                  conflictRef
                    .afterClosed()
                    .pipe(takeUntilDestroyed(this.destroyRef))
                    .subscribe((closeInstead) => {
                      if (closeInstead) {
                        this.onChangeStatus(warehouse);
                      }
                    });
                  return;
                }
              }

              this.snackBar.open(msg, 'Cerrar', {
                duration: 5500,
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

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    if (Array.isArray(err?.error?.message)) {
      return err.error.message.join(' · ');
    }
    return err?.error?.message ?? fallback;
  }
}
