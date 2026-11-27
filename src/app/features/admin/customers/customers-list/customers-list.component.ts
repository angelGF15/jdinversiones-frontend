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
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { combineLatest, of } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

import { AuthState } from '../../../../core/auth/auth.state';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { CustomersService } from '../../../../core/services/customers/customers.service';
import {
  CustomerDetail,
  CustomerListItem,
  CustomerListQuery,
  CustomerStatusCode,
  CustomerStatusOption,
  CustomerStatusVisual,
  DocumentTypeOption,
  EntityTypeOption,
  getCustomerStatusVisual,
  getEntityTypeLabel,
} from '../../../../core/models/customer.models';
import {
  DataTableColumn,
  FilterSelect,
} from '../../../../shared/models/data-table.models';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
  DataTableColumnDirective,
  DataTableComponent,
  ListFiltersComponent,
  PaginationComponent,
} from '../../../../shared/components';
import { ListQueryState } from '../../../../shared/utils/list-query-state';
import { CustomerFormDialogComponent } from '../dialogs/customer-form-dialog/customer-form-dialog.component';

const DEFAULT_CUSTOMER_STATUSES: CustomerStatusOption[] = [
  { id: 'active', code: 'active', name: 'Activo' },
  { id: 'inactive', code: 'inactive', name: 'Inactivo' },
  { id: 'blocked', code: 'blocked', name: 'Bloqueado' },
];

@Component({
  selector: 'app-customers-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatMenuModule,
    MatTooltipModule,
    HasPermissionDirective,
    DataTableComponent,
    DataTableColumnDirective,
    ListFiltersComponent,
    PaginationComponent,
  ],
  templateUrl: './customers-list.component.html',
  styleUrls: ['./customers-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomersListComponent implements OnInit, OnDestroy {
  private readonly customersService = inject(CustomersService);
  private readonly authState = inject(AuthState);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  public readonly queryState = new ListQueryState<CustomerListQuery>(
    this.route,
    this.router,
    {
      defaultPage: 1,
      defaultPageSize: 20,
    }
  );

  // --- Signals de listado ---
  public readonly items = signal<CustomerListItem[]>([]);
  public readonly total = signal<number>(0);
  public readonly totalPages = signal<number>(1);
  public readonly isLoading = signal<boolean>(false);
  public readonly isUpdatingStatus = signal<string | null>(null);
  public readonly errorMessage = signal<string | null>(null);

  // --- Catálogos ---
  public readonly statuses = signal<CustomerStatusOption[]>(DEFAULT_CUSTOMER_STATUSES);
  public readonly entityTypes = signal<EntityTypeOption[]>([]);
  public readonly documentTypes = signal<DocumentTypeOption[]>([]);

  private readonly reloadTrigger = signal<number>(0);

  // --- KPIs de página ---
  public readonly activePageCount = computed<number>(
    () => this.items().filter((c) => c.statusCode === 'active').length
  );

  public readonly blockedPageCount = computed<number>(
    () => this.items().filter((c) => c.statusCode === 'blocked').length
  );

  public readonly pageTotalSpent = computed<number>(() =>
    this.items().reduce((acc, c) => acc + Number(c.totalSpent ?? 0), 0)
  );

  public readonly selectFilters = computed<FilterSelect[]>(() => {
    const statusOptions = this.statuses().map((st) => ({
      value: st.code,
      label: st.name,
    }));

    const entityOptions = this.entityTypes().map((et) => ({
      value: et.id,
      label: getEntityTypeLabel(et.name),
    }));

    return [
      {
        key: 'statusCode',
        label: 'Estado',
        options: statusOptions,
        allowClear: true,
      },
      {
        key: 'entityTypeId',
        label: 'Tipo de persona',
        options: entityOptions,
        allowClear: true,
      },
    ];
  });

  public readonly columns: DataTableColumn<CustomerListItem>[] = [
    { key: 'fullName', header: 'Cliente', width: '240px' },
    { key: 'documentNumber', header: 'Documento', width: '160px' },
    { key: 'email', header: 'Contacto', width: '220px' },
    { key: 'statusCode', header: 'Estado', width: '130px', align: 'center' },
    { key: 'totalSpent', header: 'Actividad / Gasto', width: '190px', align: 'right' },
    { header: 'Acciones', width: '175px', align: 'right', stickyEnd: true },
  ];

  ngOnInit(): void {
    this.loadCatalogs();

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
          this.customersService.list(query).pipe(
            catchError((err: HttpErrorResponse) => {
              this.errorMessage.set(
                this.extractErrorMessage(
                  err,
                  'Ocurrió un error al cargar el listado de clientes.'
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

  public getStatusVisual(code: string): CustomerStatusVisual {
    return getCustomerStatusVisual(code);
  }

  public getEntityShortLabel(entityTypeName: string): string {
    return entityTypeName?.toLowerCase() === 'juridica' ? 'Jurídica' : 'Natural';
  }

  public getInitials(fullName: string): string {
    const parts = String(fullName ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return 'CL';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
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

  public onFilterChange(filters: Record<string, unknown>): void {
    this.queryState.updateFilters(filters);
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

  public onOpenDetail(customer: CustomerListItem): void {
    this.router.navigate(['/admin/customers', customer.id]);
  }

  public onOpenPurchases(customer: CustomerListItem, event?: Event): void {
    event?.stopPropagation();
    this.router.navigate(['/admin/customers', customer.id], {
      queryParams: { tab: 'purchases' },
    });
  }

  public onCreateCustomer(): void {
    const dialogRef = this.dialog.open(CustomerFormDialogComponent, {
      width: '660px',
      maxWidth: '95vw',
      data: {
        entityTypes: this.entityTypes(),
        documentTypes: this.documentTypes(),
        statuses: this.statuses(),
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((created: CustomerDetail | null) => {
        if (created) {
          this.retry();
        }
      });
  }

  public onEditCustomer(customer: CustomerListItem, event?: Event): void {
    event?.stopPropagation();

    const dialogRef = this.dialog.open(CustomerFormDialogComponent, {
      width: '660px',
      maxWidth: '95vw',
      data: {
        customer,
        entityTypes: this.entityTypes(),
        documentTypes: this.documentTypes(),
        statuses: this.statuses(),
      },
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated: CustomerDetail | null) => {
        if (updated) {
          this.retry();
        }
      });
  }

  public onRequestStatusChange(
    customer: CustomerListItem,
    nextStatus: CustomerStatusCode
  ): void {
    if (customer.statusCode === nextStatus || this.isUpdatingStatus()) {
      return;
    }

    if (nextStatus === 'blocked') {
      const dialogData: ConfirmDialogData = {
        title: `¿Bloquear a ${customer.fullName}?`,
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
            this.executeStatusChange(customer, nextStatus);
          }
        });
      return;
    }

    this.executeStatusChange(customer, nextStatus);
  }

  private executeStatusChange(
    customer: CustomerListItem,
    nextStatus: CustomerStatusCode
  ): void {
    this.isUpdatingStatus.set(customer.id);

    const request$ =
      !this.authState.hasPermission('CUSTOMER_EDIT') &&
      this.authState.hasPermission('CUSTOMER_DELETE') &&
      (nextStatus === 'blocked' || nextStatus === 'inactive')
        ? this.customersService.softDelete(customer.id, nextStatus)
        : this.customersService.updateStatus(customer.id, nextStatus);

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.isUpdatingStatus.set(null);
        const visual = getCustomerStatusVisual(updated.statusCode);
        this.snackBar.open(
          `Estado de "${updated.fullName}" cambiado a ${visual.label}.`,
          'Cerrar',
          { duration: 3500, horizontalPosition: 'right', verticalPosition: 'top' }
        );
        this.retry();
      },
      error: (err: HttpErrorResponse) => {
        this.isUpdatingStatus.set(null);
        this.snackBar.open(
          this.extractErrorMessage(err, 'No se pudo actualizar el estado del cliente.'),
          'Cerrar',
          { duration: 5000, horizontalPosition: 'right', verticalPosition: 'top' }
        );
      },
    });
  }

  private loadCatalogs(): void {
    this.customersService
      .getStatuses()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          if (list.length > 0) {
            this.statuses.set(list);
          }
        },
        error: () => {},
      });

    this.customersService
      .getEntityTypes()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.entityTypes.set(list.filter((et) => et.isActive !== false)),
        error: () => {},
      });

    this.customersService
      .getDocumentTypes()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.documentTypes.set(list.filter((dt) => dt.isActive !== false)),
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
