import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  SalesChannel,
  SalesChannelListResponse,
  SalesChannelListQuery,
  CreateSalesChannelRequest,
  UpdateSalesChannelRequest,
  SetSalesChannelStatusRequest,
} from '../../models/sales-channel.models';

@Injectable({
  providedIn: 'root',
})
export class SalesChannelsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;
  private readonly baseUrl = `${this.apiUrl}/sales-channels`;

  /**
   * Consulta el listado paginado de canales de venta con métricas agregadas.
   * Requiere permiso SALES_CHANNEL_VIEW.
   */
  public list(query: SalesChannelListQuery = {}): Observable<SalesChannelListResponse> {
    return this.http.get<SalesChannelListResponse>(this.baseUrl, {
      params: this.buildParams(query),
    });
  }

  /**
   * Consulta únicamente los canales de venta activos (limit: 100).
   * Requiere permiso SALES_CHANNEL_VIEW.
   */
  public listActive(): Observable<SalesChannel[]> {
    return this.list({ page: 1, limit: 100, isActive: true }).pipe(
      map((res) => res.items)
    );
  }

  /**
   * Obtiene el detalle de un canal de venta por su UUID.
   * Requiere permiso SALES_CHANNEL_VIEW.
   */
  public getById(id: string): Observable<SalesChannel> {
    return this.http.get<SalesChannel>(`${this.baseUrl}/${id}`);
  }

  /**
   * Crea un nuevo canal de venta personalizado.
   * Requiere permiso SALES_CHANNEL_CREATE.
   */
  public create(body: CreateSalesChannelRequest): Observable<SalesChannel> {
    return this.http.post<SalesChannel>(this.baseUrl, body);
  }

  /**
   * Actualiza parcialmente un canal de venta (el código de canales del sistema es inmutable).
   * Requiere permiso SALES_CHANNEL_EDIT.
   */
  public update(id: string, body: UpdateSalesChannelRequest): Observable<SalesChannel> {
    return this.http.patch<SalesChannel>(`${this.baseUrl}/${id}`, body);
  }

  /**
   * Activa o desactiva un canal de venta (impide desactivar el último canal activo).
   * Requiere permiso SALES_CHANNEL_EDIT.
   */
  public setStatus(id: string, isActive: boolean): Observable<SalesChannel> {
    const payload: SetSalesChannelStatusRequest = { isActive };
    return this.http.patch<SalesChannel>(`${this.baseUrl}/${id}/status`, payload);
  }

  /**
   * Elimina físicamente un canal personalizado sin ventas asociadas.
   * Requiere permiso SALES_CHANNEL_DELETE.
   */
  public remove(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.baseUrl}/${id}`);
  }

  private buildParams(query: SalesChannelListQuery): HttpParams {
    let params = new HttpParams()
      .set('page', (query.page ?? 1).toString())
      .set('limit', (query.limit ?? 50).toString());

    if (query.search !== undefined && query.search !== null && query.search.trim() !== '') {
      params = params.set('search', query.search.trim());
    }

    if (query.isActive !== undefined && query.isActive !== null) {
      params = params.set('isActive', String(query.isActive));
    }

    return params;
  }
}
