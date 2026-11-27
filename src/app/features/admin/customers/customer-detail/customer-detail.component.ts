import {
  Component,
  OnInit,
  DestroyRef,
  Injector,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject, combineLatest, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

import { AuthState } from '../../../../core/auth/auth.state';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { CustomersService } from '../../../../core/services/customers/customers.service';
import {
  CustomerAddress,
  CustomerDetail,
  CustomerPurchaseItem,
  CustomerPurchaseSource,
  CustomerPurchasesExportFormat,
  CustomerPurchasesQuery,
  CustomerStatusCode,
  CustomerStatusVisual,
  getCustomerStatusVisual,
  getEntityTypeLabel,
} from '../../../../core/models/customer.models';
import { DataTableColumn } from '../../../../shared/models/data-table.models';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
  DataTableColumnDirective,
  DataTableComponent,
  PaginationComponent,
} from '../../../../shared/components';
import {
  DateRangeBarComponent,
  DateRangeValue,
} from '../../inventory/movements/components/date-range-bar/date-range-bar.component';
import { CustomerFormDialogComponent } from '../dialogs/customer-form-dialog/customer-form-dialog.component';
import { CustomerAddressDialogComponent } from '../dialogs/customer-address-dialog/customer-address-dialog.component';

export type CustomerDetailTab = 'profile' | 'addresses' | 'purchases';

interface PurchaseSourceMeta {
  label: string;
  badgeClass: string;
  icon: string;
}

const PURCHASE_SOURCE_META: Record<CustomerPurchaseSource, PurchaseSourceMeta> = {
  sale: {
    label: 'Venta',
    badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
    icon: 'point_of_sale',
  },
  order: {
    label: 'Orden',
    badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20',
    icon: 'shopping_bag',
  },
  quote: {
    label: 'Cotización',
    badgeClass: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20',
    icon: 'request_quote',
  },
};

@Component({
  selector: 'app-customer-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatMenuModule,
    MatTooltipModule,
    HasPermissionDirective,
    DataTableComponent,
    DataTableColumnDirective,
    PaginationComponent,
    DateRangeBarComponent,
  ],
  templateUrl: './customer-detail.component.html',
  styleUrls: ['./customer-detail.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomerDetailComponent implements OnInit {
  private readonly customersService = inject(CustomersService);
  private readonly authState = inject(AuthState);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  // --- Signals de cliente ---
  public readonly customerId = signal<string>('');
  public readonly customer = signal<CustomerDetail | null>(null);
  public readonly isLoading = signal<boolean>(true);
  public readonly isMutating = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);

  // --- Tabs ---
  public readonly activeTab = signal<CustomerDetailTab>('profile');

  // --- Signals de Historial de Compras ---
  public readonly purchases = signal<CustomerPurchaseItem[]>([]);
  public readonly purchasesTotal = signal<number>(0);
  public readonly purchasesTotalPages = signal<number>(1);
  public readonly purchasesPage = signal<number>(1);
  public readonly purchasesLimit = signal<number>(20);
  public readonly purchasesSource = signal<CustomerPurchaseSource | null>(null);
  public readonly purchasesSearch = signal<string>('');
  public readonly purchasesSearchInput = signal<string>('');
  public readonly purchasesDateFrom = signal<string | null>(null);
  public readonly purchasesDateTo = signal<string | null>(null);
  public readonly isLoadingPurchases = signal<boolean>(false);
  public readonly purchasesError = signal<string | null>(null);
  public readonly isExporting = signal<boolean>(false);
  public readonly exportingFormat = signal<CustomerPurchasesExportFormat | null>(null);

  private readonly customerReloadTrigger = signal<number>(0);
  private readonly purchasesReloadTrigger = signal<number>(0);
  private readonly purchasesLoadedOnce = signal<boolean>(false);
  private readonly searchInputSubject = new Subject<string>();

  // --- Computed ---
  public readonly statusVisual = computed<CustomerStatusVisual>(() =>
    getCustomerStatusVisual(this.customer()?.statusCode)
  );

  public readonly entityTypeLabel = computed<string>(() =>
    getEntityTypeLabel(this.customer()?.entityTypeName)
  );

  public readonly initials = computed<string>(() => {
    const name = this.customer()?.fullName ?? '';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'CL';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  });

  public readonly sortedAddresses = computed<CustomerAddress[]>(() => {
    const list = this.customer()?.addresses ?? [];
    return [...list].sort((a, b) => {
      if (a.isDefault !== b.isDefault) {
        return a.isDefault ? -1 : 1;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  });

  public readonly purchasesQuery = computed<CustomerPurchasesQuery>(() => {
    const query: CustomerPurchasesQuery = {
      page: this.purchasesPage(),
      limit: this.purchasesLimit(),
    };
    const src = this.purchasesSource();
    if (src) query.source = src;
    const search = this.purchasesSearch().trim();
    if (search) query.search = search;
    const from = this.purchasesDateFrom();
    if (from) query.dateFrom = from;
    const to = this.purchasesDateTo();
    if (to) query.dateTo = to;
    return query;
  });

  public readonly purchaseColumns: DataTableColumn<CustomerPurchaseItem>[] = [
    { key: 'source', header: 'Origen', width: '130px' },
    { key: 'documentNumber', header: 'Folio / Fecha', width: '190px' },
    { key: 'channelOrMethod', header: 'Canal / Método', width: '165px' },
    { key: 'statusName', header: 'Estado', width: '130px', align: 'center' },
    { key: 'itemsCount', header: 'Artículos', width: '135px', align: 'center' },
    { key: 'total', header: 'Total', width: '140px', align: 'right' },
    { header: 'Detalle', width: '100px', align: 'right', stickyEnd: true },
  ];

  ngOnInit(): void {
    this.hydrateTabFromQueryParams(this.route.snapshot.queryParamMap.get('tab'));

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        this.hydrateTabFromQueryParams(params.get('tab'));
      });

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = params.get('id') ?? '';
        if (id && id !== this.customerId()) {
          this.customerId.set(id);
          this.purchasesLoadedOnce.set(false);
          this.purchasesPage.set(1);
        }
      });

    this.searchInputSubject
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((term) => {
        this.purchasesSearch.set(term);
        this.purchasesPage.set(1);
      });

    // Carga reactiva del cliente
    combineLatest([
      toObservable(this.customerId, { injector: this.injector }),
      toObservable(this.customerReloadTrigger, { injector: this.injector }),
    ])
      .pipe(
        tap(() => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap(([id]) => {
          if (!id) {
            return of(null);
          }
          return this.customersService.getById(id).pipe(
            catchError((err: HttpErrorResponse) => {
              this.errorMessage.set(
                this.extractErrorMessage(err, 'No se pudo cargar la ficha del cliente.')
              );
              return of(null);
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((detail) => {
        this.isLoading.set(false);
        if (detail) {
          this.customer.set(detail);
        }
      });

    // Carga reactiva del historial cuando la pestaña purchases está activa o ya se activó
    combineLatest([
      toObservable(this.customerId, { injector: this.injector }),
      toObservable(this.activeTab, { injector: this.injector }),
      toObservable(this.purchasesQuery, { injector: this.injector }),
      toObservable(this.purchasesReloadTrigger, { injector: this.injector }),
    ])
      .pipe(
        switchMap(([id, tab, query]) => {
          if (!id || (tab !== 'purchases' && !this.purchasesLoadedOnce())) {
            return of(null);
          }
          this.purchasesLoadedOnce.set(true);
          this.isLoadingPurchases.set(true);
          this.purchasesError.set(null);
          return this.customersService.listPurchases(id, query).pipe(
            catchError((err: HttpErrorResponse) => {
              this.isLoadingPurchases.set(false);
              this.purchasesError.set(
                this.extractErrorMessage(err, 'No se pudo cargar el historial de compras.')
              );
              return of(null);
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((res) => {
        if (res) {
          this.isLoadingPurchases.set(false);
          this.purchases.set(res.items);
          this.purchasesTotal.set(res.total);
          this.purchasesTotalPages.set(res.totalPages);
        }
      });
  }

  public setTab(tab: CustomerDetailTab): void {
    if (this.activeTab() === tab) return;
    this.activeTab.set(tab);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  public retryCustomer(): void {
    this.customerReloadTrigger.update((v) => v + 1);
  }

  public retryPurchases(): void {
    this.purchasesReloadTrigger.update((v) => v + 1);
  }

  public canChangeToActive(): boolean {
    return this.authState.hasPermission('CUSTOMER_EDIT');
  }

  public canBlockOrDeactivate(): boolean {
    return (
      this.authState.hasPermission('CUSTOMER_EDIT') ||
      this.authState.hasPermission('CUSTOMER_DELETE')
    );
  }

  public onEditCustomer(): void {
    const current = this.customer();
    if (!current) return;

    const dialogRef = this.dialog.open(CustomerFormDialogComponent, {
      width: '660px',
      maxWidth: '95vw',
      data: { customer: current },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated: CustomerDetail | null) => {
        if (updated) {
          this.customer.set(updated);
        }
      });
  }

  public onRequestStatusChange(nextStatus: CustomerStatusCode): void {
    const current = this.customer();
    if (!current || current.statusCode === nextStatus || this.isMutating()) {
      return;
    }

    if (nextStatus === 'blocked') {
      const dialogData: ConfirmDialogData = {
        title: `¿Bloquear a ${current.fullName}?`,
        message:
          'Al bloquear a este cliente no podrá realizar nuevas compras en el checkout público, ni asociarse a nuevas ventas o cotizaciones. Su historial comercial se conservará intacto.',
        confirmText: 'Sí, bloquear cliente',
        cancelText: 'Cancelar',
        isDestructive: true,
        icon: 'block',
      };

      const dialogRef = this.dialog.open(ConfirmDialogComponent, {
        width: '440px',
        maxWidth: '95vw',
        data: dialogData,
      });

      dialogRef
        .afterClosed()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((confirmed: boolean) => {
          if (confirmed) {
            this.executeStatusChange(current.id, nextStatus);
          }
        });
      return;
    }

    this.executeStatusChange(current.id, nextStatus);
  }

  public onAddAddress(): void {
    const current = this.customer();
    if (!current) return;

    const dialogRef = this.dialog.open(CustomerAddressDialogComponent, {
      width: '580px',
      maxWidth: '95vw',
      data: {
        customerId: current.id,
        customerFullName: current.fullName,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated: CustomerDetail | null) => {
        if (updated) {
          this.customer.set(updated);
        }
      });
  }

  public onReplaceAddress(address: CustomerAddress): void {
    const current = this.customer();
    if (!current) return;

    const dialogRef = this.dialog.open(CustomerAddressDialogComponent, {
      width: '580px',
      maxWidth: '95vw',
      data: {
        customerId: current.id,
        customerFullName: current.fullName,
        address,
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated: CustomerDetail | null) => {
        if (updated) {
          this.customer.set(updated);
        }
      });
  }

  public onSetDefaultAddress(address: CustomerAddress): void {
    const current = this.customer();
    if (!current || address.isDefault || this.isMutating()) return;

    this.isMutating.set(true);
    this.customersService
      .setDefaultAddress(current.id, address.customerAddressId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.isMutating.set(false);
          this.customer.set(updated);
          this.snackBar.open('Dirección predeterminada actualizada.', 'Cerrar', {
            duration: 3500,
            horizontalPosition: 'right',
            verticalPosition: 'top',
          });
        },
        error: (err: HttpErrorResponse) => {
          this.isMutating.set(false);
          this.snackBar.open(
            this.extractErrorMessage(err, 'No se pudo marcar la dirección como predeterminada.'),
            'Cerrar',
            { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
      });
  }

  public onRemoveAddress(address: CustomerAddress): void {
    const current = this.customer();
    if (!current || this.isMutating()) return;

    const label = address.label ? `"${address.label}"` : address.addressLine;
    const dialogData: ConfirmDialogData = {
      title: `¿Desvincular dirección ${label}?`,
      message:
        'Se desvinculará esta dirección del perfil del cliente. Las órdenes y comprobantes históricos conservarán intacta su dirección original.',
      confirmText: 'Desvincular dirección',
      cancelText: 'Cancelar',
      isDestructive: true,
      icon: 'location_off',
    };

    const dialogRef = this.dialog.open(ConfirmDialogComponent, {
      width: '440px',
      maxWidth: '95vw',
      data: dialogData,
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed: boolean) => {
        if (!confirmed) return;

        this.isMutating.set(true);
        this.customersService
          .removeAddress(current.id, address.customerAddressId)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (updated) => {
              this.isMutating.set(false);
              this.customer.set(updated);
              this.snackBar.open('Dirección desvinculada del perfil.', 'Cerrar', {
                duration: 3500,
                horizontalPosition: 'right',
                verticalPosition: 'top',
              });
            },
            error: (err: HttpErrorResponse) => {
              this.isMutating.set(false);
              this.snackBar.open(
                this.extractErrorMessage(err, 'No se pudo desvincular la dirección.'),
                'Cerrar',
                { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
              );
            },
          });
      });
  }

  // --- Filtros y acciones del Historial Unificado ---
  public onSourceFilterChange(source: CustomerPurchaseSource | null): void {
    this.purchasesSource.set(source);
    this.purchasesPage.set(1);
  }

  public onPurchasesSearchInput(value: string): void {
    this.purchasesSearchInput.set(value);
    this.searchInputSubject.next(value);
  }

  public clearPurchasesSearch(): void {
    this.purchasesSearchInput.set('');
    this.purchasesSearch.set('');
    this.purchasesPage.set(1);
  }

  public onDateRangeChange(range: DateRangeValue): void {
    this.purchasesDateFrom.set(range.dateFrom);
    this.purchasesDateTo.set(range.dateTo);
    this.purchasesPage.set(1);
  }

  public onPurchasesPageChange(page: number): void {
    this.purchasesPage.set(page);
  }

  public onPurchasesPageSizeChange(limit: number): void {
    this.purchasesLimit.set(limit);
    this.purchasesPage.set(1);
  }

  public resetPurchasesFilters(): void {
    this.purchasesSource.set(null);
    this.purchasesSearchInput.set('');
    this.purchasesSearch.set('');
    this.purchasesDateFrom.set(null);
    this.purchasesDateTo.set(null);
    this.purchasesPage.set(1);
  }

  public getPurchaseSourceMeta(source: CustomerPurchaseSource): PurchaseSourceMeta {
    return PURCHASE_SOURCE_META[source] ?? PURCHASE_SOURCE_META['sale'];
  }

  public onOpenPurchaseDetail(item: CustomerPurchaseItem, event?: Event): void {
    event?.stopPropagation();
    if (item.source === 'sale') {
      // NO existe ruta /admin/sales/history/:id; el detalle de venta se abre como MatDialog mediante ?saleId=
      this.router.navigate(['/admin/sales/history'], {
        queryParams: { saleId: item.recordId },
      });
      return;
    }

    this.router.navigate(['/admin/orders', item.recordId]);
  }

  public onExportPurchases(format: CustomerPurchasesExportFormat = 'xlsx'): void {
    const id = this.customerId();
    if (!id || this.isExporting()) return;

    this.isExporting.set(true);
    this.exportingFormat.set(format);

    const query = this.purchasesQuery();
    this.customersService
      .exportPurchases(
        id,
        {
          source: query.source,
          search: query.search,
          dateFrom: query.dateFrom,
          dateTo: query.dateTo,
          format,
        },
        format
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.isExporting.set(false);
          this.exportingFormat.set(null);
          this.customersService.triggerFileDownload(blob, filename);
          this.snackBar.open(
            `Historial exportado a ${format.toUpperCase()} exitosamente.`,
            'Cerrar',
            { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
        error: (err: HttpErrorResponse) => {
          this.isExporting.set(false);
          this.exportingFormat.set(null);
          this.snackBar.open(
            this.extractErrorMessage(err, 'No se pudo exportar el historial de compras.'),
            'Cerrar',
            { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
      });
  }

  private executeStatusChange(customerId: string, nextStatus: CustomerStatusCode): void {
    this.isMutating.set(true);

    const request$ =
      !this.authState.hasPermission('CUSTOMER_EDIT') &&
      this.authState.hasPermission('CUSTOMER_DELETE') &&
      (nextStatus === 'blocked' || nextStatus === 'inactive')
        ? this.customersService.softDelete(customerId, nextStatus)
        : this.customersService.updateStatus(customerId, nextStatus);

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.isMutating.set(false);
        this.customer.set(updated);
        const visual = getCustomerStatusVisual(updated.statusCode);
        this.snackBar.open(`Estado actualizado a ${visual.label}.`, 'Cerrar', {
          duration: 3500,
          horizontalPosition: 'right',
          verticalPosition: 'top',
        });
      },
      error: (err: HttpErrorResponse) => {
        this.isMutating.set(false);
        this.snackBar.open(
          this.extractErrorMessage(err, 'No se pudo cambiar el estado del cliente.'),
          'Cerrar',
          { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
        );
      },
    });
  }

  private hydrateTabFromQueryParams(rawTab: string | null): void {
    if (rawTab === 'addresses' || rawTab === 'purchases' || rawTab === 'profile') {
      this.activeTab.set(rawTab);
      if (rawTab === 'purchases') {
        this.purchasesLoadedOnce.set(true);
      }
    }
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    if (Array.isArray(err?.error?.message)) {
      return err.error.message.join(' · ');
    }
    return err?.error?.message ?? fallback;
  }
}
