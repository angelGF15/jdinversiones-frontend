import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, catchError, map, tap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ChannelsReportFilters,
  ChannelsReportResponse,
  InventoryReportFilters,
  InventoryReportResponse,
  ProductsReportFilters,
  ProductsReportResponse,
  ReportExportFormat,
  ReportExportResult,
  SalesReportFilters,
  SalesReportResponse,
} from '../../models/report.models';

/**
 * Extrae el nombre de archivo del encabezado Content-Disposition (soportando RFC 5987 UTF-8).
 */
export function parseContentDisposition(
  contentDisposition: string | null,
  fallback: string
): string {
  if (!contentDisposition) {
    return fallback;
  }

  const filenameStarMatch = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (filenameStarMatch?.[1]) {
    return decodeURIComponent(filenameStarMatch[1].trim());
  }

  const filenameMatch = contentDisposition.match(
    /filename=(?:["']?)([^"';\n]+)(?:["']?)/i
  );
  if (filenameMatch?.[1]) {
    return filenameMatch[1].trim().replace(/^["']|["']$/g, '');
  }

  return fallback;
}

/**
 * Dispara la descarga de un Blob en navegador de forma segura para SSR.
 */
export function triggerBlobDownload(
  platformId: object,
  blob: Blob,
  filename: string
): void {
  if (!isPlatformBrowser(platformId)) {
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

/**
 * Agrega un arreglo de IDs a HttpParams como lista separada por comas si tiene elementos válidos.
 */
export function appendIdsParam(
  params: HttpParams,
  key: string,
  values?: string[] | null
): HttpParams {
  if (!values || values.length === 0) {
    return params;
  }
  const clean = values.map((v) => v.trim()).filter(Boolean);
  return clean.length > 0 ? params.set(key, clean.join(',')) : params;
}

/**
 * Agrega parámetros opcionales de rango de fechas (`dateFrom`, `dateTo`) a HttpParams.
 */
export function appendDateRangeParams(
  params: HttpParams,
  filters: { dateFrom?: string | null; dateTo?: string | null }
): HttpParams {
  let next = params;
  if (filters.dateFrom && filters.dateFrom.trim() !== '') {
    next = next.set('dateFrom', filters.dateFrom.trim());
  }
  if (filters.dateTo && filters.dateTo.trim() !== '') {
    next = next.set('dateTo', filters.dateTo.trim());
  }
  return next;
}

@Injectable({
  providedIn: 'root',
})
export class ReportsService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly apiUrl = environment.apiUrl;
  private readonly baseUrl = `${this.apiUrl}/reports`;

  // --- Signals de Estado ---
  private readonly _isLoading = signal<boolean>(false);
  private readonly _isExporting = signal<boolean>(false);
  private readonly _error = signal<string | null>(null);

  public readonly isLoading = this._isLoading.asReadonly();
  public readonly isExporting = this._isExporting.asReadonly();
  public readonly error = this._error.asReadonly();

  /**
   * Consulta el reporte de inventario valorizado (GET /reports/inventory).
   * Requiere permiso REPORT_VIEW.
   */
  public getInventoryReport(
    filters: InventoryReportFilters = {}
  ): Observable<InventoryReportResponse> {
    return this.fetchReport<InventoryReportResponse>(
      '/inventory',
      this.buildInventoryParams(filters),
      'Error al cargar el reporte de inventario'
    );
  }

  /**
   * Exporta el reporte de inventario en .xlsx o .pdf (GET /reports/inventory/export).
   * Requiere permiso REPORT_EXPORT.
   */
  public exportInventoryReport(
    filters: InventoryReportFilters = {},
    format: ReportExportFormat = 'xlsx'
  ): Observable<ReportExportResult> {
    return this.exportReport(
      '/inventory/export',
      this.buildInventoryParams(filters),
      'reporte-inventario',
      format
    );
  }

  /**
   * Consulta el reporte de ventas confirmadas y cotizaciones separadas (GET /reports/sales).
   * Requiere permiso REPORT_VIEW.
   */
  public getSalesReport(
    filters: SalesReportFilters = {}
  ): Observable<SalesReportResponse> {
    return this.fetchReport<SalesReportResponse>(
      '/sales',
      this.buildSalesParams(filters),
      'Error al cargar el reporte de ventas'
    );
  }

  /**
   * Exporta el reporte de ventas y cotizaciones en .xlsx o .pdf (GET /reports/sales/export).
   * Requiere permiso REPORT_EXPORT.
   */
  public exportSalesReport(
    filters: SalesReportFilters = {},
    format: ReportExportFormat = 'xlsx'
  ): Observable<ReportExportResult> {
    return this.exportReport(
      '/sales/export',
      this.buildSalesParams(filters),
      'reporte-ventas',
      format
    );
  }

  /**
   * Consulta el ranking de productos y productos sin movimiento (GET /reports/products).
   * Requiere permiso REPORT_VIEW.
   */
  public getProductsReport(
    filters: ProductsReportFilters = {}
  ): Observable<ProductsReportResponse> {
    return this.fetchReport<ProductsReportResponse>(
      '/products',
      this.buildProductsParams(filters),
      'Error al cargar el reporte de productos'
    );
  }

  /**
   * Exporta el reporte de rendimiento de productos en .xlsx o .pdf (GET /reports/products/export).
   * Requiere permiso REPORT_EXPORT.
   */
  public exportProductsReport(
    filters: ProductsReportFilters = {},
    format: ReportExportFormat = 'xlsx'
  ): Observable<ReportExportResult> {
    return this.exportReport(
      '/products/export',
      this.buildProductsParams(filters),
      'reporte-productos',
      format
    );
  }

  /**
   * Consulta el reporte de rendimiento por canal de venta (GET /reports/channels).
   * Requiere permiso REPORT_VIEW.
   */
  public getChannelsReport(
    filters: ChannelsReportFilters = {}
  ): Observable<ChannelsReportResponse> {
    return this.fetchReport<ChannelsReportResponse>(
      '/channels',
      appendDateRangeParams(new HttpParams(), filters),
      'Error al cargar el reporte de canales'
    );
  }

  /**
   * Exporta el reporte de canales de venta en .xlsx o .pdf (GET /reports/channels/export).
   * Requiere permiso REPORT_EXPORT.
   */
  public exportChannelsReport(
    filters: ChannelsReportFilters = {},
    format: ReportExportFormat = 'xlsx'
  ): Observable<ReportExportResult> {
    return this.exportReport(
      '/channels/export',
      appendDateRangeParams(new HttpParams(), filters),
      'reporte-canales',
      format
    );
  }

  /**
   * Dispara la descarga del archivo Blob en el navegador (seguro para SSR).
   */
  public triggerFileDownload(blob: Blob, filename: string): void {
    triggerBlobDownload(this.platformId, blob, filename);
  }

  private fetchReport<T>(
    path: string,
    params: HttpParams,
    fallbackError: string
  ): Observable<T> {
    this._isLoading.set(true);
    this._error.set(null);

    return this.http.get<T>(`${this.baseUrl}${path}`, { params }).pipe(
      tap({
        next: () => {
          this._isLoading.set(false);
        },
        error: (err) => {
          const message = err?.error?.message || err?.message || fallbackError;
          this._error.set(Array.isArray(message) ? message.join(' · ') : message);
          this._isLoading.set(false);
        },
      }),
      catchError((err) => throwError(() => err))
    );
  }

  private exportReport(
    path: string,
    baseParams: HttpParams,
    fallbackPrefix: string,
    format: ReportExportFormat
  ): Observable<ReportExportResult> {
    this._isExporting.set(true);
    this._error.set(null);

    const params = baseParams.set('format', format);

    return this.http
      .get(`${this.baseUrl}${path}`, {
        params,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response: HttpResponse<Blob>) => {
          const blob = response.body ?? new Blob();
          const fallback = `${fallbackPrefix}-${new Date().toISOString().slice(0, 10)}.${format}`;
          const filename = parseContentDisposition(
            response.headers.get('content-disposition'),
            fallback
          );
          return { blob, filename };
        }),
        tap({
          next: () => {
            this._isExporting.set(false);
          },
          error: (err) => {
            const message =
              err?.error?.message || err?.message || 'Error al exportar el reporte';
            this._error.set(Array.isArray(message) ? message.join(' · ') : message);
            this._isExporting.set(false);
          },
        }),
        catchError((err) => throwError(() => err))
      );
  }

  private buildInventoryParams(filters: InventoryReportFilters): HttpParams {
    let params = new HttpParams();

    if (filters.categoryId) {
      params = params.set('categoryId', filters.categoryId);
    }
    if (filters.brandId) {
      params = params.set('brandId', filters.brandId);
    }
    if (filters.stockStatus) {
      params = params.set('stockStatus', filters.stockStatus);
    }
    if (
      filters.minStock !== undefined &&
      filters.minStock !== null &&
      Number.isFinite(filters.minStock)
    ) {
      params = params.set('minStock', String(filters.minStock));
    }
    if (
      filters.maxStock !== undefined &&
      filters.maxStock !== null &&
      Number.isFinite(filters.maxStock)
    ) {
      params = params.set('maxStock', String(filters.maxStock));
    }
    if (filters.search !== undefined && filters.search !== null && filters.search.trim() !== '') {
      params = params.set('search', filters.search.trim());
    }

    return params;
  }

  private buildSalesParams(filters: SalesReportFilters): HttpParams {
    let params = appendDateRangeParams(new HttpParams(), filters);

    if (filters.groupBy) {
      params = params.set('groupBy', filters.groupBy);
    }
    params = appendIdsParam(params, 'channelIds', filters.channelIds);

    if (filters.categoryId) {
      params = params.set('categoryId', filters.categoryId);
    }
    if (filters.productId) {
      params = params.set('productId', filters.productId);
    }

    return params;
  }

  private buildProductsParams(filters: ProductsReportFilters): HttpParams {
    let params = appendDateRangeParams(new HttpParams(), filters);

    if (filters.categoryId) {
      params = params.set('categoryId', filters.categoryId);
    }
    if (filters.brandId) {
      params = params.set('brandId', filters.brandId);
    }
    if (filters.sortBy) {
      params = params.set('sortBy', filters.sortBy);
    }
    if (
      filters.noMovementDays !== undefined &&
      filters.noMovementDays !== null &&
      Number.isFinite(filters.noMovementDays)
    ) {
      params = params.set('noMovementDays', String(filters.noMovementDays));
    }

    return params;
  }
}
