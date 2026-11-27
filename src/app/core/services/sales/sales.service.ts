import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  Sale,
  SaleStatus,
  SaleListResponse,
  SaleListQuery,
  ExportSalesQuery,
  CreateSaleRequest,
  UpdateSaleRequest,
  VoidSaleRequest,
  SaleCustomerOption,
  SalePaymentMethodOption,
} from '../../models/sale.models';
import { SalesChannel } from '../../models/sales-channel.models';

@Injectable({
  providedIn: 'root',
})
export class SalesService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly apiUrl = environment.apiUrl;
  private readonly baseUrl = `${this.apiUrl}/sales`;

  /**
   * Obtiene los canales de venta disponibles desde /sales/channels
   * (habilitado para SALES_VIEW sin requerir SALES_CHANNEL_VIEW).
   */
  public getChannels(isActive?: boolean): Observable<SalesChannel[]> {
    let params = new HttpParams();
    if (isActive !== undefined && isActive !== null) {
      params = params.set('isActive', String(isActive));
    }

    return this.http
      .get<SalesChannel[] | { items: SalesChannel[] }>(`${this.baseUrl}/channels`, { params })
      .pipe(map((res) => (Array.isArray(res) ? res : (res?.items ?? []))));
  }

  /**
   * Consulta el catálogo de estados de venta (Registrada, Anulada, etc.).
   * Requiere permiso SALES_VIEW.
   */
  public listStatuses(): Observable<SaleStatus[]> {
    return this.http.get<SaleStatus[]>(`${this.baseUrl}/statuses`);
  }

  /**
   * Busca clientes activos para el selector del Registro de Ventas sin requerir CUSTOMER_VIEW.
   * Requiere permiso SALES_CREATE.
   */
  public getActiveCustomers(search?: string, limit = 50): Observable<SaleCustomerOption[]> {
    let params = new HttpParams().set('limit', String(limit));
    if (search !== undefined && search !== null && search.trim() !== '') {
      params = params.set('search', search.trim());
    }

    return this.http.get<SaleCustomerOption[]>(`${this.baseUrl}/customers`, { params });
  }

  /**
   * Obtiene los métodos de pago activos para generar cotizaciones desde Registro de Ventas
   * sin requerir CONFIG_VIEW ni ORDER_VIEW.
   * Requiere permiso SALES_CREATE.
   */
  public getActivePaymentMethods(): Observable<SalePaymentMethodOption[]> {
    return this.http.get<SalePaymentMethodOption[]>(`${this.baseUrl}/payment-methods`);
  }

  /**
   * Descarga el PDF institucional de una cotización recién creada desde Ventas
   * sin requerir ORDER_VIEW (solo SALES_CREATE).
   */
  public downloadQuotePdf(orderId: string): Observable<{ blob: Blob; filename: string }> {
    return this.http
      .get(`${this.baseUrl}/quotes/${orderId}/pdf`, {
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
   * Consulta el listado paginado de ventas con filtros opcionales.
   * Requiere permiso SALES_VIEW.
   */
  public list(query: SaleListQuery = {}): Observable<SaleListResponse> {
    return this.http.get<SaleListResponse>(this.baseUrl, {
      params: this.buildParams(query),
    });
  }

  /**
   * Obtiene el detalle completo de una venta por su UUID, incluyendo items y lote/costo.
   * Requiere permiso SALES_VIEW.
   */
  public getById(id: string): Observable<Sale> {
    return this.http.get<Sale>(`${this.baseUrl}/${id}`);
  }

  /**
   * Registra una nueva venta (descuento automático PEPS/FIFO o lote específico por ítem).
   * Requiere permiso SALES_CREATE.
   */
  public create(body: CreateSaleRequest): Observable<Sale> {
    return this.http.post<Sale>(this.baseUrl, body);
  }

  /**
   * Actualiza únicamente campos no monetarios de una venta registrada (canal, fecha, observaciones).
   * Requiere permiso SALES_EDIT.
   */
  public update(id: string, body: UpdateSaleRequest): Observable<Sale> {
    return this.http.patch<Sale>(`${this.baseUrl}/${id}`, body);
  }

  /**
   * Anula una venta registrada exigiendo motivo de anulación y revirtiendo stock al Kardex por lote.
   * Requiere permiso SALES_DELETE.
   */
  public voidSale(id: string, bodyOrReason: VoidSaleRequest | string): Observable<Sale> {
    const payload: VoidSaleRequest =
      typeof bodyOrReason === 'string'
        ? { cancellationReason: bodyOrReason }
        : bodyOrReason;
    return this.http.post<Sale>(`${this.baseUrl}/${id}/void`, payload);
  }

  /**
   * Exporta el historial de ventas filtrado (sin paginación) a Excel (.xlsx) o CSV (.csv).
   * Requiere permiso SALES_EXPORT.
   */
  public exportSales(
    query: ExportSalesQuery = {},
    format: 'xlsx' | 'csv' = 'xlsx'
  ): Observable<{ blob: Blob; filename: string }> {
    const exportQuery: ExportSalesQuery = { ...query, format };

    return this.http
      .get(`${this.baseUrl}/export`, {
        params: this.buildExportParams(exportQuery),
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response: HttpResponse<Blob>) => {
          const blob = response.body ?? new Blob();
          const fallback = `ventas-${new Date().toISOString().slice(0, 10)}.${format}`;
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

  private appendFilterParams(params: HttpParams, query: SaleListQuery): HttpParams {
    let next = params;

    if (query.search !== undefined && query.search !== null && query.search.trim() !== '') {
      next = next.set('search', query.search.trim());
    }

    if (query.channelId) {
      next = next.set('channelId', query.channelId);
    }

    if (query.warehouseId) {
      next = next.set('warehouseId', query.warehouseId);
    }

    if (query.productId) {
      next = next.set('productId', query.productId);
    }

    if (query.sellerId) {
      next = next.set('sellerId', query.sellerId);
    }

    if (query.statusCode) {
      next = next.set('statusCode', query.statusCode);
    }

    if (query.dateFrom) {
      next = next.set('dateFrom', query.dateFrom);
    }

    if (query.dateTo) {
      next = next.set('dateTo', query.dateTo);
    }

    return next;
  }

  private buildParams(query: SaleListQuery): HttpParams {
    const base = new HttpParams()
      .set('page', (query.page ?? 1).toString())
      .set('limit', (query.limit ?? 20).toString());

    return this.appendFilterParams(base, query);
  }

  private buildExportParams(query: ExportSalesQuery): HttpParams {
    let params = new HttpParams();

    if (query.format) {
      params = params.set('format', query.format);
    }

    return this.appendFilterParams(params, query);
  }
}
