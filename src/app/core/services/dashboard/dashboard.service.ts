import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, catchError, map, tap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  DashboardMetrics,
  DashboardMetricsFilters,
  DashboardSummary,
  ReportExportFormat,
  ReportExportResult,
} from '../../models/report.models';
import {
  appendDateRangeParams,
  appendIdsParam,
  parseContentDisposition,
  triggerBlobDownload,
} from '../reports/reports.service';

@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly apiUrl = environment.apiUrl;
  private readonly baseUrl = `${this.apiUrl}/dashboard`;

  // --- Signals de Estado ---
  private readonly _summary = signal<DashboardSummary | null>(null);
  private readonly _metrics = signal<DashboardMetrics | null>(null);
  private readonly _isLoadingSummary = signal<boolean>(false);
  private readonly _isLoadingMetrics = signal<boolean>(false);
  private readonly _isExporting = signal<boolean>(false);
  private readonly _error = signal<string | null>(null);

  public readonly summary = this._summary.asReadonly();
  public readonly metrics = this._metrics.asReadonly();
  public readonly isLoadingSummary = this._isLoadingSummary.asReadonly();
  public readonly isLoadingMetrics = this._isLoadingMetrics.asReadonly();
  public readonly isExporting = this._isExporting.asReadonly();
  public readonly error = this._error.asReadonly();

  /**
   * Obtiene el resumen ejecutivo del Dashboard en tiempo real (GET /dashboard/summary).
   * Requiere permiso DASHBOARD_VIEW.
   */
  public getSummary(): Observable<DashboardSummary> {
    this._isLoadingSummary.set(true);
    this._error.set(null);

    return this.http.get<DashboardSummary>(`${this.baseUrl}/summary`).pipe(
      tap({
        next: (summary) => {
          this._summary.set(summary);
          this._isLoadingSummary.set(false);
        },
        error: (err) => {
          const message =
            err?.error?.message ||
            err?.message ||
            'Error al cargar el resumen del dashboard';
          this._error.set(Array.isArray(message) ? message.join(' · ') : message);
          this._isLoadingSummary.set(false);
        },
      }),
      catchError((err) => throwError(() => err))
    );
  }

  /**
   * Obtiene métricas estratégicas y analíticas del Dashboard filtradas (GET /dashboard/metrics).
   * Requiere permiso DASHBOARD_VIEW.
   */
  public getMetrics(
    filters: DashboardMetricsFilters = {}
  ): Observable<DashboardMetrics> {
    this._isLoadingMetrics.set(true);
    this._error.set(null);

    return this.http
      .get<DashboardMetrics>(`${this.baseUrl}/metrics`, {
        params: this.buildMetricsParams(filters),
      })
      .pipe(
        tap({
          next: (metrics) => {
            this._metrics.set(metrics);
            this._isLoadingMetrics.set(false);
          },
          error: (err) => {
            const message =
              err?.error?.message ||
              err?.message ||
              'Error al cargar las métricas del dashboard';
            this._error.set(Array.isArray(message) ? message.join(' · ') : message);
            this._isLoadingMetrics.set(false);
          },
        }),
        catchError((err) => throwError(() => err))
      );
  }

  /**
   * Exporta las métricas estratégicas del Dashboard en .xlsx o .pdf (GET /dashboard/metrics/export).
   * Requiere permiso DASHBOARD_VIEW.
   */
  public exportMetrics(
    filters: DashboardMetricsFilters = {},
    format: ReportExportFormat = 'xlsx'
  ): Observable<ReportExportResult> {
    this._isExporting.set(true);
    this._error.set(null);

    const params = this.buildMetricsParams(filters).set('format', format);

    return this.http
      .get(`${this.baseUrl}/metrics/export`, {
        params,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response: HttpResponse<Blob>) => {
          const blob = response.body ?? new Blob();
          const fallback = `dashboard-metricas-${new Date().toISOString().slice(0, 10)}.${format}`;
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
              err?.error?.message ||
              err?.message ||
              'Error al exportar las métricas del dashboard';
            this._error.set(Array.isArray(message) ? message.join(' · ') : message);
            this._isExporting.set(false);
          },
        }),
        catchError((err) => throwError(() => err))
      );
  }

  /**
   * Dispara la descarga del archivo Blob en el navegador (seguro para SSR).
   */
  public triggerFileDownload(blob: Blob, filename: string): void {
    triggerBlobDownload(this.platformId, blob, filename);
  }

  /**
   * Limpia las señales cacheadas en memoria.
   */
  public clearState(): void {
    this._summary.set(null);
    this._metrics.set(null);
    this._isLoadingSummary.set(false);
    this._isLoadingMetrics.set(false);
    this._isExporting.set(false);
    this._error.set(null);
  }

  private buildMetricsParams(filters: DashboardMetricsFilters): HttpParams {
    let params = appendDateRangeParams(new HttpParams(), filters);
    params = appendIdsParam(params, 'channelIds', filters.channelIds);
    params = appendIdsParam(params, 'categoryIds', filters.categoryIds);
    params = appendIdsParam(params, 'brandIds', filters.brandIds);
    return params;
  }
}
