import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  MovementType,
  InventoryMovement,
  InventoryMovementListResponse,
  InventoryMovementListQuery,
  ExportInventoryMovementQuery,
  CreateInventoryMovementRequest,
  InventoryStockItem,
  InventoryStockListResponse,
  InventoryStockListQuery,
  ProductConsolidatedStock,
  UpdateMinStockAlertRequest,
} from '../../models/inventory-movement.models';

@Injectable({
  providedIn: 'root',
})
export class InventoryMovementsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;
  private readonly baseUrl = `${this.apiUrl}/inventory-movements`;

  /**
   * Consulta el catálogo plano de tipos de movimiento (Entrada, Salida, Ajuste).
   * Requiere permiso INVENTORY_VIEW.
   */
  public listTypes(): Observable<MovementType[]> {
    return this.http.get<MovementType[]>(`${this.baseUrl}/types`);
  }

  /**
   * Consulta el listado paginado del Kardex de movimientos.
   * Requiere permiso INVENTORY_VIEW.
   */
  public list(
    query: InventoryMovementListQuery = {}
  ): Observable<InventoryMovementListResponse> {
    return this.http.get<InventoryMovementListResponse>(this.baseUrl, {
      params: this.buildParams(query),
    });
  }

  /**
   * Obtiene el detalle completo e inmutable de un movimiento por su UUID.
   * Requiere permiso INVENTORY_VIEW.
   */
  public getById(id: string): Observable<InventoryMovement> {
    return this.http.get<InventoryMovement>(`${this.baseUrl}/${id}`);
  }

  /**
   * Registra un movimiento de inventario atómico (Entrada, Salida o Ajuste).
   * Requiere permiso INVENTORY_CREATE.
   */
  public create(body: CreateInventoryMovementRequest): Observable<InventoryMovement> {
    return this.http.post<InventoryMovement>(this.baseUrl, body);
  }

  /**
   * Exporta el Kardex filtrado (sin paginación) a archivo Excel (.xlsx) o CSV (.csv).
   * Extrae el nombre de archivo de Content-Disposition cuando está disponible.
   * Requiere permiso INVENTORY_EXPORT.
   */
  public export(
    query: ExportInventoryMovementQuery = {},
    format: 'xlsx' | 'csv' = 'xlsx'
  ): Observable<{ blob: Blob; filename: string }> {
    const exportQuery: ExportInventoryMovementQuery = { ...query, format };

    return this.http
      .get(`${this.baseUrl}/export`, {
        params: this.buildExportParams(exportQuery),
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response: HttpResponse<Blob>) => {
          const blob = response.body ?? new Blob();
          const fallback = `kardex-inventario-${new Date().toISOString().slice(0, 10)}.${format}`;
          const filename = this.parseContentDisposition(
            response.headers.get('content-disposition'),
            fallback
          );
          return { blob, filename };
        })
      );
  }

  /**
   * Consulta las existencias actuales paginadas por par (lotId, warehouseId).
   * Requiere permiso INVENTORY_VIEW.
   */
  public listStock(
    query: InventoryStockListQuery = {}
  ): Observable<InventoryStockListResponse> {
    return this.http.get<InventoryStockListResponse>(`${this.baseUrl}/stock`, {
      params: this.buildStockParams(query),
    });
  }

  /**
   * Obtiene el stock consolidado de un producto entre todos sus lotes y almacenes.
   * Requiere permiso INVENTORY_VIEW.
   */
  public getProductConsolidatedStock(
    productId: string
  ): Observable<ProductConsolidatedStock> {
    return this.http.get<ProductConsolidatedStock>(
      `${this.baseUrl}/stock/product/${productId}`
    );
  }

  /**
   * Actualiza el umbral mínimo de alerta de stock (minStockAlert >= 0) sobre tbl_inventory.
   * Requiere permiso INVENTORY_EDIT.
   */
  public updateMinStockAlert(
    lotId: string,
    warehouseId: string,
    minStockAlert: number
  ): Observable<InventoryStockItem> {
    const payload: UpdateMinStockAlertRequest = { minStockAlert };
    return this.http.patch<InventoryStockItem>(
      `${this.baseUrl}/stock/${lotId}/${warehouseId}/min-alert`,
      payload
    );
  }

  /**
   * Extrae el nombre de archivo del header Content-Disposition (RFC 5987 o estándar).
   */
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

  /**
   * Agrega los filtros comunes de consulta del Kardex a un HttpParams dado.
   */
  private appendMovementFilterParams(
    params: HttpParams,
    query: InventoryMovementListQuery
  ): HttpParams {
    let next = params;

    if (query.search !== undefined && query.search !== null && query.search.trim() !== '') {
      next = next.set('search', query.search.trim());
    }

    if (query.productId) {
      next = next.set('productId', query.productId);
    }

    if (query.warehouseId) {
      next = next.set('warehouseId', query.warehouseId);
    }

    if (query.lotId) {
      next = next.set('lotId', query.lotId);
    }

    if (query.movementTypeId) {
      next = next.set('movementTypeId', query.movementTypeId);
    }

    if (query.movementTypeName) {
      next = next.set('movementTypeName', query.movementTypeName);
    }

    if (query.userId) {
      next = next.set('userId', query.userId);
    }

    if (query.dateFrom) {
      next = next.set('dateFrom', query.dateFrom);
    }

    if (query.dateTo) {
      next = next.set('dateTo', query.dateTo);
    }

    return next;
  }

  private buildParams(query: InventoryMovementListQuery): HttpParams {
    const base = new HttpParams()
      .set('page', (query.page ?? 1).toString())
      .set('limit', (query.limit ?? 20).toString());

    return this.appendMovementFilterParams(base, query);
  }

  private buildExportParams(query: ExportInventoryMovementQuery): HttpParams {
    let params = new HttpParams();

    if (query.format) {
      params = params.set('format', query.format);
    }

    return this.appendMovementFilterParams(params, query);
  }

  private buildStockParams(query: InventoryStockListQuery): HttpParams {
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

    if (query.lotId) {
      params = params.set('lotId', query.lotId);
    }

    if (query.lowStockOnly !== undefined && query.lowStockOnly !== null) {
      params = params.set('lowStockOnly', String(query.lowStockOnly));
    }

    return params;
  }
}
