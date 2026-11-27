import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { AuthState } from '../../../../core/auth/auth.state';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { OrdersService } from '../../../../core/services/orders/orders.service';
import {
  OrderAddressSnapshot,
  OrderDetail,
  OrderNotificationItem,
} from '../../../../core/models/order.models';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import {
  OrderOriginVisual,
  OrderStatusVisual,
  buildWhatsAppUrl,
  canTransitionOrderStatus,
  getOrderOriginVisual,
  getOrderStatusVisual,
  isQuoteStatus,
} from '../shared/order-status-visual.util';
import {
  OrderCancelDialogComponent,
  OrderCancelDialogData,
} from '../dialogs/order-cancel-dialog/order-cancel-dialog.component';

export type OrderDetailTab = 'detail' | 'notifications';

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    MatTooltipModule,
    HasPermissionDirective,
  ],
  templateUrl: './order-detail.component.html',
  styleUrls: ['./order-detail.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly ordersService = inject(OrdersService);
  private readonly authState = inject(AuthState);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly order = signal<OrderDetail | null>(null);
  public readonly activeTab = signal<OrderDetailTab>('detail');
  public readonly isLoading = signal<boolean>(true);
  public readonly isUpdatingStatus = signal<boolean>(false);
  public readonly isSavingNotes = signal<boolean>(false);
  public readonly isDownloadingPdf = signal<boolean>(false);
  public readonly retryingNotificationId = signal<string | null>(null);
  public readonly errorMessage = signal<string | null>(null);
  public readonly actionErrorMessage = signal<string | null>(null);

  public readonly internalNotesControl = new FormControl<string>('', {
    nonNullable: true,
    validators: [Validators.maxLength(2000)],
  });
  private readonly notesValue = signal<string>('');

  private currentOrderId = '';

  // --- Computados de estado y permisos ---
  public readonly canEditOrder = computed<boolean>(() =>
    this.authState.hasPermission('ORDER_EDIT')
  );

  public readonly canViewCustomer = computed<boolean>(() =>
    this.authState.hasPermission('CUSTOMER_VIEW')
  );

  public readonly statusVisual = computed<OrderStatusVisual>(() => {
    const o = this.order();
    return getOrderStatusVisual(o?.statusCode, o?.statusName);
  });

  public readonly originVisual = computed<OrderOriginVisual>(() => {
    const o = this.order();
    return getOrderOriginVisual(o?.checkoutTypeCode, o?.statusCode);
  });

  public readonly isQuote = computed<boolean>(() => isQuoteStatus(this.order()?.statusCode));

  public readonly canConfirm = computed<boolean>(() =>
    canTransitionOrderStatus(this.order()?.statusCode, 'confirmed')
  );

  public readonly canDeliver = computed<boolean>(() =>
    canTransitionOrderStatus(this.order()?.statusCode, 'delivered')
  );

  public readonly canCancel = computed<boolean>(() =>
    canTransitionOrderStatus(this.order()?.statusCode, 'cancelled')
  );

  public readonly canConvertToSale = computed<boolean>(() => {
    const status = (this.order()?.statusCode ?? '').toLowerCase();
    return status === 'confirmed' || status === 'quote';
  });

  public readonly hasAnyStockIssue = computed<boolean>(() =>
    (this.order()?.items ?? []).some((item) => item.hasStockIssue)
  );

  public readonly notifications = computed<OrderNotificationItem[]>(
    () => this.order()?.notifications ?? []
  );

  public readonly failedNotificationsCount = computed<number>(
    () =>
      this.notifications().filter((n) => (n.statusCode ?? '').toLowerCase() === 'failed').length
  );

  public readonly customerWhatsAppUrl = computed<string | null>(() => {
    const o = this.order();
    if (!o?.customerPhone) return null;
    const docType = this.isQuote() ? 'cotización' : 'pedido';
    return buildWhatsAppUrl(
      o.customerPhone,
      `Hola ${o.customerName}, le escribimos de JD Inversiones respecto a su ${docType} ${o.orderNumber}.`
    );
  });

  public readonly hasInternalNotesChanges = computed<boolean>(() => {
    const original = (this.order()?.internalNotes ?? '').trim();
    const current = this.notesValue().trim();
    return original !== current;
  });

  public readonly stepperIndex = computed<number>(() => {
    const code = (this.order()?.statusCode ?? '').toLowerCase();
    if (code === 'pending') return 0;
    if (code === 'confirmed') return 1;
    if (code === 'delivered') return 2;
    return -1;
  });

  public ngOnInit(): void {
    this.internalNotesControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((val) => this.notesValue.set(val ?? ''));

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const tab = params.get('tab');
        this.activeTab.set(tab === 'notifications' ? 'notifications' : 'detail');
      });

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = params.get('id');
        if (id) {
          this.currentOrderId = id;
          this.loadOrder(id);
        } else {
          this.isLoading.set(false);
          this.errorMessage.set('Identificador de orden inválido.');
        }
      });
  }

  public loadOrder(id: string = this.currentOrderId): void {
    if (!id) return;
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.ordersService
      .getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.setOrderState(detail);
          this.isLoading.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.isLoading.set(false);
          this.errorMessage.set(
            this.extractErrorMessage(err, 'No se pudo cargar el detalle de la orden.')
          );
        },
      });
  }

  public setTab(tab: OrderDetailTab): void {
    this.activeTab.set(tab);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  public onConfirmOrder(): void {
    const current = this.order();
    if (!current || !this.canConfirm() || this.hasAnyStockIssue() || this.isUpdatingStatus()) {
      return;
    }

    const dialogData: ConfirmDialogData = {
      title: `Confirmar Orden ${current.orderNumber}`,
      message:
        '¿Deseas confirmar esta orden? Se validará nuevamente el stock consolidado disponible sin descontarlo aún del Kardex.',
      confirmText: 'Confirmar Orden',
      cancelText: 'Volver',
      icon: 'check_circle',
    };

    this.dialog
      .open(ConfirmDialogComponent, { width: '440px', maxWidth: '95vw', data: dialogData })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed: boolean) => {
        if (!confirmed) return;
        this.executeStatusChange(current.id, 'confirmed', 'Orden confirmada exitosamente.');
      });
  }

  public onMarkDelivered(): void {
    const current = this.order();
    if (!current || !this.canDeliver() || this.isUpdatingStatus()) {
      return;
    }

    const dialogData: ConfirmDialogData = {
      title: `Marcar Entregada ${current.orderNumber}`,
      message:
        'Esta acción cerrará la orden como Entregada de forma definitiva. ¿Confirmas que el pedido fue entregado al cliente?',
      confirmText: 'Marcar como Entregada',
      cancelText: 'Volver',
      icon: 'local_shipping',
    };

    this.dialog
      .open(ConfirmDialogComponent, { width: '440px', maxWidth: '95vw', data: dialogData })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed: boolean) => {
        if (!confirmed) return;
        this.executeStatusChange(current.id, 'delivered', 'Orden marcada como entregada.');
      });
  }

  public onCancelOrder(): void {
    const current = this.order();
    if (!current || !this.canCancel() || this.isUpdatingStatus()) {
      return;
    }

    const dialogData: OrderCancelDialogData = {
      orderId: current.id,
      orderNumber: current.orderNumber,
      isQuote: this.isQuote(),
      total: current.total,
    };

    this.dialog
      .open(OrderCancelDialogComponent, { width: '520px', maxWidth: '95vw', data: dialogData })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated: OrderDetail | null) => {
        if (updated) {
          this.setOrderState(updated);
          this.actionErrorMessage.set(null);
        }
      });
  }

  public onDownloadQuotePdf(): void {
    const current = this.order();
    if (!current || !this.isQuote() || this.isDownloadingPdf()) {
      return;
    }

    this.isDownloadingPdf.set(true);
    this.ordersService
      .downloadQuotePdf(current.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ blob, filename }) => {
          this.isDownloadingPdf.set(false);
          this.ordersService.triggerFileDownload(blob, filename);
          this.snackBar.open(
            `PDF de cotización ${current.orderNumber} descargado.`,
            'Cerrar',
            { duration: 3500, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
        error: (err: HttpErrorResponse) => {
          this.isDownloadingPdf.set(false);
          this.actionErrorMessage.set(
            this.extractErrorMessage(err, 'No se pudo descargar el PDF de la cotización.')
          );
        },
      });
  }

  public onConvertToSale(): void {
    const current = this.order();
    if (!current || !this.canConvertToSale()) return;

    this.router.navigate(['/admin/sales/register'], {
      queryParams: { fromOrderId: current.id },
    });
  }

  public onSaveInternalNotes(): void {
    const current = this.order();
    if (!current || this.isSavingNotes() || this.internalNotesControl.invalid) return;

    const trimmed = this.internalNotesControl.value.trim();
    this.isSavingNotes.set(true);
    this.actionErrorMessage.set(null);

    this.ordersService
      .updateInternalNotes(current.id, trimmed || null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.isSavingNotes.set(false);
          this.setOrderState(updated);
          this.snackBar.open('Observaciones internas guardadas.', 'Cerrar', {
            duration: 3500,
            horizontalPosition: 'right',
            verticalPosition: 'top',
          });
        },
        error: (err: HttpErrorResponse) => {
          this.isSavingNotes.set(false);
          this.actionErrorMessage.set(
            this.extractErrorMessage(err, 'No se pudieron guardar las observaciones internas.')
          );
        },
      });
  }

  public onRetryNotification(notification: OrderNotificationItem): void {
    const current = this.order();
    if (
      !current ||
      notification.channelCode !== 'email' ||
      notification.statusCode !== 'failed' ||
      this.retryingNotificationId() === notification.id
    ) {
      return;
    }

    this.retryingNotificationId.set(notification.id);
    this.actionErrorMessage.set(null);

    this.ordersService
      .retryNotification(current.id, notification.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.retryingNotificationId.set(null);
          const updatedNotifications = current.notifications.map((n) =>
            n.id === res.notification.id ? res.notification : n
          );
          const failedCount = updatedNotifications.filter(
            (n) => (n.statusCode ?? '').toLowerCase() === 'failed'
          ).length;

          this.order.set({
            ...current,
            notifications: updatedNotifications,
            failedNotificationsCount: failedCount,
          });

          this.snackBar.open(
            res.message ||
              (res.sent
                ? 'Notificación reenviada exitosamente.'
                : 'El reintento de envío falló nuevamente.'),
            'Cerrar',
            { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
          );
        },
        error: (err: HttpErrorResponse) => {
          this.retryingNotificationId.set(null);
          this.actionErrorMessage.set(
            this.extractErrorMessage(err, 'No se pudo reintentar la notificación.')
          );
        },
      });
  }

  public getNotificationWhatsAppUrl(notification: OrderNotificationItem): string | null {
    const current = this.order();
    if (!current) return null;
    const message = `Notificación de orden ${current.orderNumber} · Cliente: ${current.customerName} · Total: L ${current.total.toFixed(2)}`;
    return buildWhatsAppUrl(notification.recipientContact, message);
  }

  public formatAddressPerson(address: OrderAddressSnapshot | null): string {
    if (!address) return '';
    return [address.firstName, address.lastName].filter(Boolean).join(' ').trim();
  }

  private executeStatusChange(
    orderId: string,
    targetStatus: 'confirmed' | 'delivered',
    successMessage: string
  ): void {
    this.isUpdatingStatus.set(true);
    this.actionErrorMessage.set(null);

    this.ordersService
      .updateStatus(orderId, { statusCode: targetStatus })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.isUpdatingStatus.set(false);
          this.setOrderState(updated);
          this.snackBar.open(successMessage, 'Cerrar', {
            duration: 4000,
            horizontalPosition: 'right',
            verticalPosition: 'top',
          });
        },
        error: (err: HttpErrorResponse) => {
          this.isUpdatingStatus.set(false);
          const msg = this.extractErrorMessage(
            err,
            'No se pudo actualizar el estado de la orden.'
          );
          this.actionErrorMessage.set(msg);

          // Ante 409 INSUFFICIENT_STOCK, recargar el detalle para reflejar el stock en vivo actualizado
          if (err.status === 409) {
            this.loadOrder(orderId);
          }
        },
      });
  }

  private setOrderState(detail: OrderDetail): void {
    this.order.set(detail);
    const notes = detail.internalNotes ?? '';
    this.internalNotesControl.setValue(notes, { emitEvent: false });
    this.notesValue.set(notes);
  }

  private extractErrorMessage(err: HttpErrorResponse, fallback: string): string {
    if (Array.isArray(err?.error?.message)) {
      return err.error.message.join(' · ');
    }
    return err?.error?.message ?? fallback;
  }
}
