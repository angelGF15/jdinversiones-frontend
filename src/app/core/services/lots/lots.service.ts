import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  Lot,
  LotDetail,
  LotListResponse,
  LotListQuery,
  CreateLotRequest,
  UpdateLotRequest,
} from '../../models/lot.models';

@Injectable({
  providedIn: 'root',
})
export class LotsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;
  private readonly baseUrl = `${this.apiUrl}/lots`;

  /**
   * Consulta el listado paginado de lotes con filtros opcionales.
   * Por defecto aplica page=1 y limit=20.
   * Requiere permiso INVENTORY_LOTS_VIEW.
   */
  public list(query: LotListQuery = {}): Observable<LotListResponse> {
    return this.http.get<LotListResponse>(this.baseUrl, {
      params: this.buildParams(query),
    });
  }

  /**
   * Helper para poblar selectores de lote filtrados por producto (y opcionalmente almacén)
   * en Movimientos / Kardex (limit: 100).
   * Requiere permiso INVENTORY_LOTS_VIEW.
   */
  public listByProduct(productId: string, warehouseId?: string): Observable<Lot[]> {
    return this.list({
      page: 1,
      limit: 100,
      productId,
      ...(warehouseId ? { warehouseId } : {}),
    }).pipe(map((res) => res.items));
  }

  /**
   * Obtiene el detalle completo de un lote por su UUID, incluyendo stocks[] por almacén.
   * Requiere permiso INVENTORY_LOTS_VIEW.
   */
  public getById(id: string): Observable<LotDetail> {
    return this.http.get<LotDetail>(`${this.baseUrl}/${id}`);
  }

  /**
   * Registra un nuevo lote con distribución inicial opcional multi-almacén.
   * Requiere permiso INVENTORY_LOTS_CREATE.
   */
  public create(body: CreateLotRequest): Observable<LotDetail> {
    return this.http.post<LotDetail>(this.baseUrl, body);
  }

  /**
   * Actualiza parcialmente un lote existente.
   * costPrice solo es editable si el lote no registra movimientos (hasMovements === false).
   * Requiere permiso INVENTORY_LOTS_EDIT.
   */
  public update(id: string, body: UpdateLotRequest): Observable<LotDetail> {
    return this.http.patch<LotDetail>(`${this.baseUrl}/${id}`, body);
  }

  /**
   * Construye HttpParams omitiendo valores nulos, indefinidos o cadenas vacías.
   */
  private buildParams(query: LotListQuery): HttpParams {
    let params = new HttpParams()
      .set('page', (query.page ?? 1).toString())
      .set('limit', (query.limit ?? 20).toString());

    if (query.search !== undefined && query.search !== null && query.search.trim() !== '') {
      params = params.set('search', query.search.trim());
    }

    if (query.productId) {
      params = params.set('productId', query.productId);
    }

    if (query.warehouseId) {
      params = params.set('warehouseId', query.warehouseId);
    }

    if (query.hasStock !== undefined && query.hasStock !== null) {
      params = params.set('hasStock', String(query.hasStock));
    }

    return params;
  }
}
