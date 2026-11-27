import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  CheckoutTypeOption,
  CreateQuoteRequest,
  OrderDetail,
  OrderListQuery,
  OrderListResponse,
  OrderNotificationItem,
  OrderPaymentMethodOption,
  OrderStatusOption,
  RetryOrderNotificationResponse,
  UpdateOrderInternalNotesRequest,
  UpdateOrderStatusRequest,
} from '../../models/order.models';

@Injectable({
  providedIn: 'root',
})
export class OrdersService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly apiUrl = environment.apiUrl;
  private readonly baseUrl = `${this.apiUrl}/orders`;

  /**
   * Obtiene el catálogo de estados de orden (pending, confirmed, delivered, cancelled, quote).
   * Requiere permiso ORDER_VIEW.
   */
  public getStatuses(): Observable<OrderStatusOption[]> {
    return this.http.get<OrderStatusOption[]>(`${this.baseUrl}/statuses`);
  }

  /**
   * Obtiene el catálogo de orígenes de orden (public, admin).
   * Requiere permiso ORDER_VIEW.
   */
  public getCheckoutTypes(): Observable<CheckoutTypeOption[]> {
    return this.http.get<CheckoutTypeOption[]>(`${this.baseUrl}/checkout-types`);
  }

  /**
   * Obtiene los métodos de pago disponibles para filtrar órdenes sin requerir CONFIG_VIEW.
   * Requiere permiso ORDER_VIEW.
   */
  public getPaymentMethods(): Observable<OrderPaymentMethodOption[]> {
    return this.http.get<OrderPaymentMethodOption[]>(`${this.baseUrl}/payment-methods`);
  }

  /**
   * Consulta el listado paginado de órdenes y cotizaciones con filtros opcionales.
   * Requiere permiso ORDER_VIEW.
   */
  public list(query: OrderListQuery = {}): Observable<OrderListResponse> {
    return this.http.get<OrderListResponse>(this.baseUrl, {
      params: this.buildParams(query),
    });
  }

  /**
   * Obtiene el detalle completo de una orden o cotización por UUID.
   * Requiere permiso ORDER_VIEW.
   */
  public getById(id: string): Observable<OrderDetail> {
    return this.http.get<OrderDetail>(`${this.baseUrl}/${id}`);
  }

  /**
   * Ejecuta una transición válida de estado (pending→confirmed, confirmed→delivered, pending/quote→cancelled).
   * Requiere permiso ORDER_EDIT.
   */
  public updateStatus(id: string, body: UpdateOrderStatusRequest): Observable<OrderDetail> {
    return this.http.patch<OrderDetail>(`${this.baseUrl}/${id}/status`, body);
  }

  /**
   * Actualiza o limpia las observaciones internas exclusivas del panel administrativo.
   * Requiere permiso ORDER_EDIT.
   */
  public updateInternalNotes(
    id: string,
    bodyOrNotes: UpdateOrderInternalNotesRequest | string | null
  ): Observable<OrderDetail> {
    const payload: UpdateOrderInternalNotesRequest =
      typeof bodyOrNotes === 'object' && bodyOrNotes !== null && 'internalNotes' in bodyOrNotes
        ? bodyOrNotes
        : { internalNotes: bodyOrNotes };

    return this.http.patch<OrderDetail>(`${this.baseUrl}/${id}/internal-notes`, payload);
  }

  /**
   * Consulta la bitácora de notificaciones de una orden.
   * Requiere permiso ORDER_VIEW.
   */
  public listNotifications(orderId: string): Observable<OrderNotificationItem[]> {
    return this.http.get<OrderNotificationItem[]>(`${this.baseUrl}/${orderId}/notifications`);
  }

  /**
   * Reintenta manualmente el envío de una notificación fallida por correo electrónico.
   * Requiere permiso ORDER_EDIT.
   */
  public retryNotification(
    orderId: string,
    notificationId: string
  ): Observable<RetryOrderNotificationResponse> {
    return this.http.post<RetryOrderNotificationResponse>(
      `${this.baseUrl}/${orderId}/notifications/${notificationId}/retry`,
      {}
    );
  }

  /**
   * Crea una nueva cotización comercial (COT-YYYYMMDD-XXXX) sin descontar inventario.
   * Requiere permiso SALES_CREATE.
   */
  public createQuote(payload: CreateQuoteRequest): Observable<OrderDetail> {
    return this.http.post<OrderDetail>(`${this.baseUrl}/quotes`, payload);
  }

  /**
   * Descarga el PDF institucional de una cotización.
   * Requiere permiso ORDER_VIEW.
   */
  public downloadQuotePdf(orderId: string): Observable<{ blob: Blob; filename: string }> {
    return this.http
      .get(`${this.baseUrl}/${orderId}/quote-pdf`, {
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response: HttpResponse<Blob>) => {
          const blob = response.body ?? new Blob([], { type: 'application/pdf' });
          const fallback = `cotizacion-${orderId.slice(0, 8)}.pdf`;
          const filename = this.parseContentDisposition(
            response.headers.get('content-disposition'),
            fallback
          );
          return { blob, filename };
        })
      );
  }

  /**
   * Dispara la descarga de un archivo Blob en el navegador de forma segura para SSR.
   */
  public triggerFileDownload(blob: Blob, filename: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    if (typeof window === 'undefined' || !window.URL?.createObjectURL) {
      return;
    }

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

  private parseContentDisposition(
    contentDisposition: string | null,
    fallback: string
  ): string {
    if (!contentDisposition) {
      return fallback;
    }

    const filenameStarMatch = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
    if (filenameStarMatch && filenameStarMatch[1]) {
      return decodeURIComponent(filenameStarMatch[1].trim());
    }

    const filenameMatch = contentDisposition.match(
      /filename=(?:["']?)([^"';\n]+)(?:["']?)/i
    );
    if (filenameMatch && filenameMatch[1]) {
      return filenameMatch[1].trim().replace(/^["']|["']$/g, '');
    }

    return fallback;
  }

  private buildParams(query: OrderListQuery): HttpParams {
    let params = new HttpParams()
      .set('page', (query.page ?? 1).toString())
      .set('limit', (query.limit ?? 20).toString());

    if (query.search !== undefined && query.search !== null && query.search.trim() !== '') {
      params = params.set('search', query.search.trim());
    }

    if (query.statusCode) {
      params = params.set('statusCode', query.statusCode);
    }

    if (query.paymentMethodId) {
      params = params.set('paymentMethodId', query.paymentMethodId);
    }

    if (query.checkoutTypeCode) {
      params = params.set('checkoutTypeCode', query.checkoutTypeCode);
    }

    if (query.customerId) {
      params = params.set('customerId', query.customerId);
    }

    if (query.dateFrom) {
      params = params.set('dateFrom', query.dateFrom);
    }

    if (query.dateTo) {
      params = params.set('dateTo', query.dateTo);
    }

    return params;
  }
}
