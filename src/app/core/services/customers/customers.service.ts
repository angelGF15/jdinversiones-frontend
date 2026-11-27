import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  CreateCustomerAddressRequest,
  CreateCustomerRequest,
  CustomerDeleteMode,
  CustomerDetail,
  CustomerListQuery,
  CustomerListResponse,
  CustomerPurchaseListResponse,
  CustomerPurchasesExportFormat,
  CustomerPurchasesQuery,
  CustomerStatusCode,
  CustomerStatusOption,
  DocumentTypeOption,
  EntityTypeOption,
  ExportCustomerPurchasesQuery,
  ReplaceCustomerAddressRequest,
  UpdateCustomerRequest,
} from '../../models/customer.models';

@Injectable({
  providedIn: 'root',
})
export class CustomersService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly apiUrl = environment.apiUrl;
  private readonly baseUrl = `${this.apiUrl}/customers`;

  /**
   * Obtiene el catálogo de estados de cliente (active, inactive, blocked).
   */
  public getStatuses(): Observable<CustomerStatusOption[]> {
    return this.http.get<CustomerStatusOption[]>(`${this.baseUrl}/statuses`);
  }

  /**
   * Obtiene el catálogo de tipos de entidad activos (natural, juridica).
   */
  public getEntityTypes(): Observable<EntityTypeOption[]> {
    return this.http.get<EntityTypeOption[]>(`${this.baseUrl}/entity-types`);
  }

  /**
   * Obtiene el catálogo de tipos de documento activos (DNI, RTN, PASSPORT).
   */
  public getDocumentTypes(): Observable<DocumentTypeOption[]> {
    return this.http.get<DocumentTypeOption[]>(`${this.baseUrl}/document-types`);
  }

  /**
   * Lista clientes paginados con filtros de búsqueda, estado y tipo de entidad.
   */
  public list(query: CustomerListQuery = {}): Observable<CustomerListResponse> {
    let params = new HttpParams()
      .set('page', (query.page ?? 1).toString())
      .set('limit', (query.limit ?? 20).toString());

    if (query.search && query.search.trim().length > 0) {
      params = params.set('search', query.search.trim());
    }

    if (query.statusCode && query.statusCode.trim().length > 0) {
      params = params.set('statusCode', query.statusCode.trim().toLowerCase());
    }

    if (query.entityTypeId && query.entityTypeId.trim().length > 0) {
      params = params.set('entityTypeId', query.entityTypeId.trim());
    }

    return this.http.get<CustomerListResponse>(this.baseUrl, { params });
  }

  /**
   * Obtiene el detalle completo de un cliente incluyendo direcciones inmutables.
   */
  public getById(id: string): Observable<CustomerDetail> {
    return this.http.get<CustomerDetail>(`${this.baseUrl}/${id}`);
  }

  /**
   * Crea un nuevo cliente.
   */
  public create(payload: CreateCustomerRequest): Observable<CustomerDetail> {
    return this.http.post<CustomerDetail>(this.baseUrl, payload);
  }

  /**
   * Actualiza los datos personales, fiscales o notas de un cliente.
   */
  public update(id: string, payload: UpdateCustomerRequest): Observable<CustomerDetail> {
    return this.http.patch<CustomerDetail>(`${this.baseUrl}/${id}`, payload);
  }

  /**
   * Cambia el estado operativo del cliente (active, inactive, blocked).
   */
  public updateStatus(id: string, statusCode: CustomerStatusCode): Observable<CustomerDetail> {
    return this.http.patch<CustomerDetail>(`${this.baseUrl}/${id}/status`, { statusCode });
  }

  /**
   * Aplica baja lógica al cliente (blocked por defecto o inactive).
   */
  public softDelete(id: string, mode: CustomerDeleteMode = 'blocked'): Observable<CustomerDetail> {
    const params = new HttpParams().set('mode', mode);
    return this.http.delete<CustomerDetail>(`${this.baseUrl}/${id}`, { params });
  }

  /**
   * Agrega una nueva dirección inmutable al cliente.
   */
  public addAddress(
    customerId: string,
    payload: CreateCustomerAddressRequest
  ): Observable<CustomerDetail> {
    return this.http.post<CustomerDetail>(`${this.baseUrl}/${customerId}/addresses`, payload);
  }

  /**
   * Reemplaza una dirección del cliente creando una nueva fila inmutable en tbl_addresses.
   */
  public replaceAddress(
    customerId: string,
    customerAddressId: string,
    payload: ReplaceCustomerAddressRequest
  ): Observable<CustomerDetail> {
    return this.http.put<CustomerDetail>(
      `${this.baseUrl}/${customerId}/addresses/${customerAddressId}`,
      payload
    );
  }

  /**
   * Marca una dirección como predeterminada para el cliente.
   */
  public setDefaultAddress(
    customerId: string,
    customerAddressId: string
  ): Observable<CustomerDetail> {
    return this.http.patch<CustomerDetail>(
      `${this.baseUrl}/${customerId}/addresses/${customerAddressId}/default`,
      {}
    );
  }

  /**
   * Desvincula una dirección del cliente preservando el registro histórico en tbl_addresses.
   */
  public removeAddress(customerId: string, customerAddressId: string): Observable<CustomerDetail> {
    return this.http.delete<CustomerDetail>(
      `${this.baseUrl}/${customerId}/addresses/${customerAddressId}`
    );
  }

  /**
   * Consulta el historial unificado de compras (ventas, órdenes, cotizaciones) del cliente.
   */
  public listPurchases(
    customerId: string,
    query: CustomerPurchasesQuery = {}
  ): Observable<CustomerPurchaseListResponse> {
    const base = new HttpParams()
      .set('page', (query.page ?? 1).toString())
      .set('limit', (query.limit ?? 20).toString());

    return this.http.get<CustomerPurchaseListResponse>(`${this.baseUrl}/${customerId}/purchases`, {
      params: this.appendPurchasesFilterParams(base, query),
    });
  }

  /**
   * Exporta el historial unificado de compras a Excel (.xlsx) o CSV (.csv).
   */
  public exportPurchases(
    customerId: string,
    query: ExportCustomerPurchasesQuery = {},
    format: CustomerPurchasesExportFormat = 'xlsx'
  ): Observable<{ blob: Blob; filename: string }> {
    const resolvedFormat = query.format ?? format;
    let params = new HttpParams().set('format', resolvedFormat);
    params = this.appendPurchasesFilterParams(params, query);

    return this.http
      .get(`${this.baseUrl}/${customerId}/purchases/export`, {
        params,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response: HttpResponse<Blob>) => {
          const blob = response.body ?? new Blob();
          const fallback = `cliente-compras-${new Date().toISOString().slice(0, 10)}.${resolvedFormat}`;
          const filename = this.parseContentDisposition(
            response.headers.get('content-disposition'),
            fallback
          );
          return { blob, filename };
        })
      );
  }

  /**
   * Dispara la descarga de un Blob en navegador de forma segura para SSR.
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

  private appendPurchasesFilterParams(
    params: HttpParams,
    query: CustomerPurchasesQuery
  ): HttpParams {
    let next = params;

    if (query.source) {
      next = next.set('source', query.source);
    }

    if (query.search && query.search.trim().length > 0) {
      next = next.set('search', query.search.trim());
    }

    if (query.dateFrom && query.dateFrom.trim().length > 0) {
      next = next.set('dateFrom', query.dateFrom.trim());
    }

    if (query.dateTo && query.dateTo.trim().length > 0) {
      next = next.set('dateTo', query.dateTo.trim());
    }

    return next;
  }

  private parseContentDisposition(contentDisposition: string | null, fallback: string): string {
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
}
