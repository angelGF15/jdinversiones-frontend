import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  PublicBrand,
  PublicCategory,
  PublicHomeResponse,
  PublicProductDetail,
  PublicProductsListResponse,
  PublicProductsQuery,
} from '../../models/public-catalog.models';

/**
 * Construye una URL oficial de WhatsApp (https://wa.me/...) a partir de un número telefónico.
 * Extrae únicamente dígitos; si tiene exactamente 8 dígitos antepone el código de Honduras (504).
 */
export function buildWhatsAppUrl(
  rawPhone: string | null | undefined,
  message: string
): string | null {
  if (!rawPhone) {
    return null;
  }

  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) {
    return null;
  }

  const normalized = digits.length === 8 ? `504${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Formatea un monto monetario de forma determinística entre SSR (Node) y navegador
 * con separadores de miles por coma y dos decimales (ej. "L 28,990.00").
 */
export function formatPublicPrice(price: number, symbol = 'L'): string {
  const safePrice = Number.isFinite(price) ? price : 0;
  const fixed = Math.abs(safePrice).toFixed(2);
  const [integerPart, decimalPart] = fixed.split('.');
  const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sign = safePrice < 0 ? '-' : '';
  const cleanSymbol = symbol?.trim() || 'L';

  return `${sign}${cleanSymbol} ${formattedInteger}.${decimalPart}`;
}

@Injectable({
  providedIn: 'root',
})
export class PublicCatalogService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;
  private readonly baseUrl = `${this.apiUrl}/public`;

  /**
   * GET /public/home — datos consolidados de portada (destacados, categorías, marcas y moneda).
   */
  public getHome(): Observable<PublicHomeResponse> {
    return this.http.get<PublicHomeResponse>(`${this.baseUrl}/home`);
  }

  /**
   * GET /public/products — listado paginado del catálogo público con filtros y ordenamiento.
   */
  public getProducts(query: PublicProductsQuery = {}): Observable<PublicProductsListResponse> {
    return this.http.get<PublicProductsListResponse>(`${this.baseUrl}/products`, {
      params: this.buildProductsParams(query),
    });
  }

  /**
   * GET /public/products/:slug — detalle completo de un producto activo por su slug.
   */
  public getProductBySlug(slug: string): Observable<PublicProductDetail> {
    return this.http.get<PublicProductDetail>(
      `${this.baseUrl}/products/${encodeURIComponent(slug.trim())}`
    );
  }

  /**
   * GET /public/categories — categorías activas ordenadas por displayOrder y nombre.
   */
  public getCategories(): Observable<PublicCategory[]> {
    return this.http
      .get<PublicCategory[] | { items: PublicCategory[] }>(`${this.baseUrl}/categories`)
      .pipe(map((res) => (Array.isArray(res) ? res : (res.items ?? []))));
  }

  /**
   * GET /public/brands — marcas activas con al menos un producto activo en catálogo.
   */
  public getBrands(): Observable<PublicBrand[]> {
    return this.http
      .get<PublicBrand[] | { items: PublicBrand[] }>(`${this.baseUrl}/brands`)
      .pipe(map((res) => (Array.isArray(res) ? res : (res.items ?? []))));
  }

  private buildProductsParams(query: PublicProductsQuery): HttpParams {
    let params = new HttpParams();

    if (query.search !== undefined && query.search.trim() !== '') {
      params = params.set('search', query.search.trim());
    }

    if (query.category !== undefined && query.category.trim() !== '') {
      params = params.set('category', query.category.trim());
    }

    if (query.brands && query.brands.length > 0) {
      const cleanBrands = query.brands.map((b) => b.trim()).filter(Boolean);
      if (cleanBrands.length > 0) {
        params = params.set('brands', cleanBrands.join(','));
      }
    }

    if (query.minPrice !== undefined && query.minPrice !== null && Number.isFinite(query.minPrice)) {
      params = params.set('minPrice', String(query.minPrice));
    }

    if (query.maxPrice !== undefined && query.maxPrice !== null && Number.isFinite(query.maxPrice)) {
      params = params.set('maxPrice', String(query.maxPrice));
    }

    if (query.inStockOnly !== undefined) {
      params = params.set('inStockOnly', String(query.inStockOnly));
    }

    if (query.featuredOnly !== undefined) {
      params = params.set('featuredOnly', String(query.featuredOnly));
    }

    if (query.sort) {
      params = params.set('sort', query.sort);
    }

    if (query.page !== undefined && query.page !== null) {
      params = params.set('page', String(query.page));
    }

    if (query.limit !== undefined && query.limit !== null) {
      params = params.set('limit', String(query.limit));
    }

    return params;
  }
}
