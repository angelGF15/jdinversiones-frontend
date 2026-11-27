import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  WarehouseStatus,
  WarehouseStatusCode,
  Warehouse,
  WarehouseListResponse,
  WarehouseListQuery,
  CreateWarehouseRequest,
  UpdateWarehouseRequest,
  SetWarehouseStatusRequest,
} from '../../models/warehouse.models';

@Injectable({
  providedIn: 'root',
})
export class WarehousesService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;
  private readonly baseUrl = `${this.apiUrl}/warehouses`;

  /**
   * Consulta el catálogo completo de estados disponibles para almacenes.
   * Devuelve un arreglo plano (active, maintenance, inactive, closed).
   * Requiere permiso WAREHOUSE_VIEW.
   */
  public listStatuses(): Observable<WarehouseStatus[]> {
    return this.http.get<WarehouseStatus[]>(`${this.baseUrl}/statuses`);
  }

  /**
   * Consulta el listado paginado de almacenes con filtros opcionales.
   * Por defecto aplica page=1 y limit=20.
   * Requiere permiso WAREHOUSE_VIEW.
   */
  public list(query: WarehouseListQuery = {}): Observable<WarehouseListResponse> {
    return this.http.get<WarehouseListResponse>(this.baseUrl, {
      params: this.buildParams(query),
    });
  }

  /**
   * Consulta los almacenes activos (limit: 100, statusCode: 'active')
   * para poblar selectores en Lotes y Movimientos / Kardex.
   * Requiere permiso WAREHOUSE_VIEW.
   */
  public listActive(): Observable<Warehouse[]> {
    return this.list({ page: 1, limit: 100, statusCode: 'active' }).pipe(
      map((res) => res.items)
    );
  }

  /**
   * Obtiene el detalle completo de un almacén por su UUID, incluyendo inventory[].
   * Requiere permiso WAREHOUSE_VIEW.
   */
  public getById(id: string): Observable<Warehouse> {
    return this.http.get<Warehouse>(`${this.baseUrl}/${id}`);
  }

  /**
   * Registra un nuevo almacén.
   * Fuerza isMain=true si es el primero o reasigna principal atómicamente.
   * Requiere permiso WAREHOUSE_CREATE.
   */
  public create(body: CreateWarehouseRequest): Observable<Warehouse> {
    return this.http.post<Warehouse>(this.baseUrl, body);
  }

  /**
   * Actualiza parcialmente un almacén existente (address: null limpia la dirección).
   * Requiere permiso WAREHOUSE_EDIT.
   */
  public update(id: string, body: UpdateWarehouseRequest): Observable<Warehouse> {
    return this.http.patch<Warehouse>(`${this.baseUrl}/${id}`, body);
  }

  /**
   * Designa un almacén activo como el almacén principal atómicamente.
   * Requiere permiso WAREHOUSE_EDIT.
   */
  public setMain(id: string): Observable<Warehouse> {
    return this.http.patch<Warehouse>(`${this.baseUrl}/${id}/main`, {});
  }

  /**
   * Cambia el estado operativo del almacén (active, maintenance, inactive, closed).
   * Requiere permiso WAREHOUSE_EDIT.
   */
  public setStatus(id: string, statusCode: WarehouseStatusCode): Observable<Warehouse> {
    const payload: SetWarehouseStatusRequest = { statusCode };
    return this.http.patch<Warehouse>(`${this.baseUrl}/${id}/status`, payload);
  }

  /**
   * Elimina físicamente un almacén si no es principal ni tiene historial/stock.
   * Requiere permiso WAREHOUSE_DELETE.
   */
  public remove(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.baseUrl}/${id}`);
  }

  /**
   * Construye HttpParams omitiendo valores nulos, indefinidos o cadenas vacías.
   */
  private buildParams(query: WarehouseListQuery): HttpParams {
    let params = new HttpParams()
      .set('page', (query.page ?? 1).toString())
      .set('limit', (query.limit ?? 20).toString());

    if (query.search !== undefined && query.search !== null && query.search.trim() !== '') {
      params = params.set('search', query.search.trim());
    }

    if (query.statusId) {
      params = params.set('statusId', query.statusId);
    }

    if (query.statusCode) {
      params = params.set('statusCode', query.statusCode);
    }

    if (query.isMain !== undefined && query.isMain !== null) {
      params = params.set('isMain', String(query.isMain));
    }

    return params;
  }
}
