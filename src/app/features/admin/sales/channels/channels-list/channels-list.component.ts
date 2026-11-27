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
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { combineLatest, of } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

import { HasPermissionDirective } from '../../../../../core/directives/has-permission.directive';
import { AuthState } from '../../../../../core/auth/auth.state';
import { SalesChannelsService } from '../../../../../core/services/sales-channels/sales-channels.service';
import {
  SalesChannel,
  SalesChannelListQuery,
  SalesChannelVisual,
  getSalesChannelVisual,
  isSystemSalesChannelCode,
} from '../../../../../core/models/sales-channel.models';
import {
  DataTableColumn,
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
import { ChannelFormDialogComponent } from '../dialogs';

@Component({
  selector: 'app-channels-list',
  standalone: true,
  imports: [
    CommonModule,
    MatTooltipModule,
    HasPermissionDirective,
    DataTableComponent,
    DataTableColumnDirective,
    ListFiltersComponent,
    PaginationComponent,
  ],
  templateUrl: './channels-list.component.html',
  styleUrls: ['./channels-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelsListComponent implements OnInit, OnDestroy {
  private readonly salesChannelsService = inject(SalesChannelsService);
  private readonly authState = inject(AuthState);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  public readonly queryState = new ListQueryState<SalesChannelListQuery>(
    this.route,
    this.router,
    {
      defaultPage: 1,
      defaultPageSize: 50,
    }
  );

  // --- Signals de estado ---
  public readonly items = signal<SalesChannel[]>([]);
  public readonly total = signal<number>(0);
  public readonly totalPages = signal<number>(1);
  public readonly isLoading = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);

  private readonly reloadTrigger = signal<number>(0);

  // --- KPIs computados ---
  public readonly activeChannelsCount = computed<number>(
    () => this.items().filter((ch) => ch.isActive).length
  );

  public readonly totalSalesCount = computed<number>(() =>
    this.items().reduce((acc, ch) => acc + (ch.salesCount ?? 0), 0)
  );

  public readonly totalRevenue = computed<number>(() =>
    this.items().reduce((acc, ch) => acc + (ch.totalRevenue ?? 0), 0)
  );

  public readonly toggleFilters: FilterToggle[] = [
    { key: 'isActive', label: 'Solo activos' },
  ];

  public readonly columns: DataTableColumn<SalesChannel>[] = [
    { key: 'name', header: 'Canal de Venta', width: '280px' },
    { key: 'salesCount', header: 'Ventas', width: '130px', align: 'center' },
    { key: 'totalRevenue', header: 'Ingresos', width: '160px', align: 'right' },
    { key: 'isActive', header: 'Estado', width: '130px', align: 'center' },
    { header: 'Acciones', width: '160px', align: 'right', stickyEnd: true },
  ];

  ngOnInit(): void {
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
          this.salesChannelsService.list(query).pipe(
            catchError((err: HttpErrorResponse) => {
              this.errorMessage.set(
                this.extractErrorMessage(
                  err,
                  'Ocurrió un error al cargar el listado de canales de venta.'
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

  public getVisual(code: string): SalesChannelVisual {
    return getSalesChannelVisual(code);
  }

  public isSystemChannel(channel: SalesChannel): boolean {
    return channel.isSystem === true || isSystemSalesChannelCode(channel.code);
  }

  public onFilterChange(filters: Record<string, unknown>): void {
    const normalized: Record<string, unknown> = {
      ...filters,
      isActive: filters['isActive'] === true ? true : null,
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

  public onNewChannel(): void {
    const dialogRef = this.dialog.open(ChannelFormDialogComponent, {
      width: '520px',
      maxWidth: '95vw',
      data: { mode: 'create' },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved: SalesChannel | null) => {
        if (saved) {
          this.retry();
        }
      });
  }

  public onEditChannel(channel: SalesChannel): void {
    const dialogRef = this.dialog.open(ChannelFormDialogComponent, {
      width: '520px',
      maxWidth: '95vw',
      data: { mode: 'edit', channel },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved: SalesChannel | null) => {
        if (saved) {
          this.retry();
        }
      });
  }

  public onToggleStatus(channel: SalesChannel): void {
    const nextStatus = !channel.isActive;
    const actionLabel = nextStatus ? 'Activar' : 'Desactivar';

    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      width: '440px',
      data: {
        title: `${actionLabel} canal de venta`,
        message: nextStatus
          ? `¿Deseas activar el canal "${channel.name}" para que vuelva a estar disponible al registrar ventas?`
          : `¿Deseas desactivar el canal "${channel.name}"? Sus ventas históricas permanecerán intactas.`,
        confirmText: actionLabel,
        cancelText: 'Cancelar',
        icon: nextStatus ? 'check_circle' : 'block',
        isDestructive: !nextStatus,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (!confirmed) return;

        this.salesChannelsService
          .setStatus(channel.id, nextStatus)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (updated) => {
              this.snackBar.open(
                `Canal "${updated.name}" ${updated.isActive ? 'activado' : 'desactivado'} exitosamente.`,
                'Cerrar',
                { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
              );
              this.retry();
            },
            error: (err: HttpErrorResponse) => {
              this.snackBar.open(
                this.extractErrorMessage(err, 'No se pudo cambiar el estado del canal.'),
                'Cerrar',
                { duration: 5500, horizontalPosition: 'right', verticalPosition: 'top' }
              );
            },
          });
      });
  }

  public onDeleteChannel(channel: SalesChannel): void {
    if (this.isSystemChannel(channel)) {
      return;
    }

    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      width: '460px',
      data: {
        title: 'Eliminar canal de venta',
        message: `¿Estás seguro de eliminar el canal "${channel.name}"? Esta acción no se puede deshacer.`,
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

        this.salesChannelsService
          .remove(channel.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.snackBar.open(
                `Canal "${channel.name}" eliminado exitosamente.`,
                'Cerrar',
                { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
              );
              this.retry();
            },
            error: (err: HttpErrorResponse) => {
              const msg = this.extractErrorMessage(err, 'No se pudo eliminar el canal de venta.');
              const errorCode = err?.error?.code as string | undefined;

              if (err.status === 409 && (errorCode === 'CHANNEL_IN_USE' || msg.toLowerCase().includes('venta'))) {
                const canDeactivate =
                  channel.isActive && this.authState.hasPermission('SALES_CHANNEL_EDIT');

                if (canDeactivate) {
                  const conflictRef = this.dialog.open(ConfirmDialogComponent, {
                    width: '480px',
                    data: {
                      title: 'Canal con ventas asociadas',
                      message: `${msg}\n\nAl tener ventas registradas en el historial, no puede eliminarse físicamente. ¿Deseas desactivarlo en su lugar?`,
                      confirmText: 'Desactivar canal',
                      cancelText: 'Cerrar',
                      icon: 'warning',
                      isDestructive: false,
                    },
                  });

                  conflictRef
                    .afterClosed()
                    .pipe(takeUntilDestroyed(this.destroyRef))
                    .subscribe((deactivateInstead) => {
                      if (deactivateInstead) {
                        this.salesChannelsService
                          .setStatus(channel.id, false)
                          .pipe(takeUntilDestroyed(this.destroyRef))
                          .subscribe({
                            next: (updated) => {
                              this.snackBar.open(
                                `Canal "${updated.name}" desactivado exitosamente.`,
                                'Cerrar',
                                { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
                              );
                              this.retry();
                            },
                            error: (statusErr: HttpErrorResponse) => {
                              this.snackBar.open(
                                this.extractErrorMessage(statusErr, 'No se pudo desactivar el canal.'),
                                'Cerrar',
                                { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
                              );
                            },
                          });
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

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    if (Array.isArray(err?.error?.message)) {
      return err.error.message.join(' · ');
    }
    return err?.error?.message ?? fallback;
  }
}
