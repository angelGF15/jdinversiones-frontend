import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { combineLatest, of } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

import { AuthState } from '../../../../core/auth/auth.state';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { OrdersService } from '../../../../core/services/orders/orders.service';
import {
  CheckoutTypeOption,
  OrderListItem,
  OrderListQuery,
  OrderPaymentMethodOption,
  OrderStatusOption,
} from '../../../../core/models/order.models';
import {
  DataTableColumn,
  FilterSelect,
} from '../../../../shared/models/data-table.models';
import {
  DataTableColumnDirective,
  DataTableComponent,
  ListFiltersComponent,
  PaginationComponent,
} from '../../../../shared/components';
import { ListQueryState } from '../../../../shared/utils/list-query-state';
import {
  DateRangeBarComponent,
  DateRangeValue,
} from '../../inventory/movements/components/date-range-bar/date-range-bar.component';
import {
  OrderOriginVisual,
  OrderStatusVisual,
  getOrderOriginVisual,
  getOrderStatusVisual,
  isQuoteStatus,
} from '../shared/order-status-visual.util';
import {
  QuoteCreateDialogComponent,
  QuoteCreateDialogResult,
} from '../dialogs/quote-create-dialog/quote-create-dialog.component';

const DEFAULT_ORDER_STATUSES: OrderStatusOption[] = [
  { id: 'pending', code: 'pending', name: 'Pendiente' },
  { id: 'confirmed', code: 'confirmed', name: 'Confirmada' },
  { id: 'delivered', code: 'delivered', name: 'Entregada' },
  { id: 'cancelled', code: 'cancelled', name: 'Cancelada' },
  { id: 'quote', code: 'quote', name: 'Cotización' },
];

const DEFAULT_CHECKOUT_TYPES: CheckoutTypeOption[] = [
  { id: 'public', code: 'public', name: 'Tienda Pública', description: null, isActive: true },
  { id: 'admin', code: 'admin', name: 'Panel Administrativo', description: null, isActive: true },
];

@Component({
  selector: 'app-orders-list',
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
  templateUrl: './orders-list.component.html',
  styleUrls: ['./orders-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrdersListComponent implements OnInit, OnDestroy {
  private readonly ordersService = inject(OrdersService);
  private readonly authState = inject(AuthState);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  public readonly queryState = new ListQueryState<OrderListQuery>(
    this.route,
    this.router,
    {
      defaultPage: 1,
      defaultPageSize: 20,
    }
  );

  // --- Signals de datos ---
  public readonly items = signal<OrderListItem[]>([]);
  public readonly total = signal<number>(0);
  public readonly totalPages = signal<number>(1);
  public readonly isLoading = signal<boolean>(false);
  public readonly downloadingPdfId = signal<string | null>(null);
  public readonly errorMessage = signal<string | null>(null);

  // --- Catálogos para filtros ---
  public readonly statuses = signal<OrderStatusOption[]>(DEFAULT_ORDER_STATUSES);
  public readonly checkoutTypes = signal<CheckoutTypeOption[]>(DEFAULT_CHECKOUT_TYPES);
  public readonly paymentMethods = signal<OrderPaymentMethodOption[]>([]);

  private readonly reloadTrigger = signal<number>(0);

  // --- Permisos reactivos ---
  public readonly canViewCustomer = computed<boolean>(() =>
    this.authState.hasPermission('CUSTOMER_VIEW')
  );

  // --- KPIs de página ---
  public readonly pendingPageCount = computed<number>(
    () => this.items().filter((o) => o.statusCode === 'pending').length
  );

  public readonly quotesPageCount = computed<number>(
    () => this.items().filter((o) => isQuoteStatus(o.statusCode)).length
  );

  public readonly failedAlertsPageCount = computed<number>(() =>
    this.items().reduce((acc, o) => acc + (o.failedNotificationsCount || 0), 0)
  );

  public readonly activePageTotal = computed<number>(() =>
    this.items()
      .filter((o) => o.statusCode !== 'cancelled')
      .reduce((acc, o) => acc + (o.total ?? 0), 0)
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
    const statusOptions = this.statuses().map((st) => ({
      value: st.code,
      label: st.name,
    }));

    const originOptions = this.checkoutTypes().map((ct) => ({
      value: ct.code,
      label: ct.name,
    }));

    const paymentOptions = this.paymentMethods().map((pm) => ({
      value: pm.id,
      label: pm.isActive ? pm.name : `${pm.name} (Inactivo)`,
    }));

    return [
      {
        key: 'statusCode',
        label: 'Estado',
        options: statusOptions,
        allowClear: true,
      },
      {
        key: 'checkoutTypeCode',
        label: 'Origen',
        options: originOptions,
        allowClear: true,
      },
      {
        key: 'paymentMethodId',
        label: 'Método de pago',
        options: paymentOptions,
        allowClear: true,
      },
    ];
  });

  public readonly columns: DataTableColumn<OrderListItem>[] = [
    { key: 'orderNumber', header: 'Folio / Origen', width: '220px' },
    { key: 'customerName', header: 'Cliente', width: '210px' },
    { key: 'paymentMethodName', header: 'Método de pago', width: '165px' },
    { key: 'statusCode', header: 'Estado', width: '140px', align: 'center' },
    { key: 'total', header: 'Total / Ítems', width: '150px', align: 'right' },
    { key: 'createdAt', header: 'Fecha / Vigencia', width: '170px' },
    { header: 'Acciones', width: '130px', align: 'right', stickyEnd: true },
  ];

  public ngOnInit(): void {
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
          this.ordersService.list(query).pipe(
            catchError((err: HttpErrorResponse) => {
              this.errorMessage.set(
                this.extractErrorMessage(
                  err,
                  'Ocurrió un error al cargar el listado de órdenes y cotizaciones.'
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

  public ngOnDestroy(): void {
    this.queryState.destroy();
  }

  public getStatusVisual(code: string, fallbackName?: string): OrderStatusVisual {
    return getOrderStatusVisual(code, fallbackName);
  }

  public getOriginVisual(checkoutTypeCode: string, statusCode: string): OrderOriginVisual {
    return getOrderOriginVisual(checkoutTypeCode, statusCode);
  }

  public isQuote(statusCode: string): boolean {
    return isQuoteStatus(statusCode);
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

  public onOpenDetail(order: OrderListItem): void {
    this.router.navigate(['/admin/orders', order.id]);
  }

  public onOpenNotifications(order: OrderListItem, event: Event): void {
    event.stopPropagation();
    this.router.navigate(['/admin/orders', order.id], {
      queryParams: { tab: 'notifications' },
    });
  }

  public onDownloadQuotePdf(order: OrderListItem, event: Event): void {
    event.stopPropagation();
    if (!this.isQuote(order.statusCode) || this.downloadingPdfId() === order.id) {
      return;
    }

    this.downloadingPdfId.set(order.id);
    this.ordersService
      .downloadQuotePdf(order.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.downloadingPdfId.set(null);
          this.ordersService.triggerFileDownload(blob, filename);
          this.snackBar.open(
            `PDF de cotización ${order.orderNumber} descargado.`,
            'Cerrar',
            { duration: 3500, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
        error: (err: HttpErrorResponse) => {
          this.downloadingPdfId.set(null);
          this.snackBar.open(
            this.extractErrorMessage(err, 'No se pudo descargar el PDF de la cotización.'),
            'Cerrar',
            { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
      });
  }

  public onOpenNewQuoteDialog(): void {
    const dialogRef = this.dialog.open(QuoteCreateDialogComponent, {
      width: '760px',
      maxWidth: '95vw',
      data: { mode: 'full' },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result: QuoteCreateDialogResult | null) => {
        if (result?.order) {
          this.retry();
        }
      });
  }

  private loadFilterCatalogs(): void {
    this.ordersService
      .getStatuses()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          if (list && list.length > 0) this.statuses.set(list);
        },
        error: () => {},
      });

    this.ordersService
      .getCheckoutTypes()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          if (list && list.length > 0) this.checkoutTypes.set(list);
        },
        error: () => {},
      });

    this.ordersService
      .getPaymentMethods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.paymentMethods.set(list || []),
        error: () => {},
      });
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    if (Array.isArray(err?.error?.message)) {
      return err.error.message.join(' · ');
    }
    return err?.error?.message ?? fallback;
  }
}
