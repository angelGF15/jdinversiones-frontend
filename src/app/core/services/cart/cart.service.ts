import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { catchError, finalize, map, tap } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { PublicCurrencyInfo } from '../../models/public-catalog.models';
import {
  CheckoutRequest,
  PublicCart,
  PublicOrderSummary,
  PublicPaymentMethod,
} from '../../models/public-checkout.models';

export const CART_SESSION_STORAGE_KEY = 'jd_cart_session_id';

@Injectable({
  providedIn: 'root',
})
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly baseUrl = `${environment.apiUrl}/public`;

  private inMemorySessionId = '';

  private readonly _cart = signal<PublicCart | null>(null);
  private readonly _loading = signal<boolean>(false);
  private readonly _updatingProductId = signal<string | null>(null);
  private readonly _drawerOpen = signal<boolean>(false);
  private readonly _error = signal<string | null>(null);

  public readonly cart = this._cart.asReadonly();
  public readonly items = computed(() => this._cart()?.items ?? []);
  public readonly itemCount = computed(() => this._cart()?.itemCount ?? 0);
  public readonly subtotal = computed(() => this._cart()?.subtotal ?? 0);
  public readonly currency = computed<PublicCurrencyInfo>(
    () => this._cart()?.currency ?? { code: 'HNL', symbol: 'L' }
  );
  public readonly hasStockIssues = computed(() => this._cart()?.hasStockIssues ?? false);
  public readonly loading = this._loading.asReadonly();
  public readonly updatingProductId = this._updatingProductId.asReadonly();
  public readonly drawerOpen = this._drawerOpen.asReadonly();
  public readonly error = this._error.asReadonly();

  /**
   * Obtiene o genera el identificador de sesión anónimo del carrito.
   * En SSR retorna cadena vacía y nunca accede a sessionStorage.
   */
  public getSessionId(): string {
    if (!this.isBrowser) {
      return '';
    }

    try {
      const existing = sessionStorage.getItem(CART_SESSION_STORAGE_KEY)?.trim();
      if (existing) {
        this.inMemorySessionId = existing;
        return existing;
      }
    } catch {
      if (this.inMemorySessionId) {
        return this.inMemorySessionId;
      }
    }

    if (!this.inMemorySessionId) {
      this.inMemorySessionId = this.generateUuidV4();
    }

    try {
      sessionStorage.setItem(CART_SESSION_STORAGE_KEY, this.inMemorySessionId);
    } catch {
      // Ignorar si sessionStorage está restringido (navegación privada)
    }

    return this.inMemorySessionId;
  }

  /**
   * GET /public/cart — carga el carrito de la sesión actual (solo en navegador).
   */
  public loadCart(): Observable<PublicCart | null> {
    if (!this.isBrowser) {
      return of(null);
    }

    this._loading.set(true);
    this._error.set(null);

    return this.http
      .get<PublicCart>(`${this.baseUrl}/cart`, { headers: this.sessionHeaders() })
      .pipe(
        tap((cart) => {
          this._cart.set(cart);
        }),
        catchError((err: unknown) => {
          this._error.set(this.extractErrorMessage(err, 'No se pudo cargar tu carrito.'));
          return of(null);
        }),
        finalize(() => {
          this._loading.set(false);
        })
      );
  }

  /**
   * POST /public/cart/items — suma `quantityToAdd` a la cantidad existente en el carrito.
   */
  public addItem(productId: string, quantityToAdd: number): Observable<PublicCart> {
    if (!this.isBrowser) {
      return throwError(() => new Error('El carrito solo está disponible en el navegador.'));
    }

    const existing = this.items().find((item) => item.productId === productId);
    const nextQty = (existing?.quantity ?? 0) + quantityToAdd;

    this._updatingProductId.set(productId);
    this._error.set(null);

    return this.http
      .post<PublicCart>(
        `${this.baseUrl}/cart/items`,
        { productId, quantity: nextQty },
        { headers: this.sessionHeaders() }
      )
      .pipe(
        tap((cart) => {
          this._cart.set(cart);
        }),
        catchError((err: unknown) => {
          this._error.set(
            this.extractErrorMessage(err, 'No se pudo agregar el producto al carrito.')
          );
          return throwError(() => err);
        }),
        finalize(() => {
          this._updatingProductId.set(null);
        })
      );
  }

  /**
   * PATCH /public/cart/items/:productId — establece la cantidad exacta de un ítem.
   */
  public updateQuantity(productId: string, quantity: number): Observable<PublicCart> {
    if (!this.isBrowser) {
      return throwError(() => new Error('El carrito solo está disponible en el navegador.'));
    }

    this._updatingProductId.set(productId);
    this._error.set(null);

    return this.http
      .patch<PublicCart>(
        `${this.baseUrl}/cart/items/${encodeURIComponent(productId)}`,
        { quantity },
        { headers: this.sessionHeaders() }
      )
      .pipe(
        tap((cart) => {
          this._cart.set(cart);
        }),
        catchError((err: unknown) => {
          this._error.set(
            this.extractErrorMessage(err, 'No se pudo actualizar la cantidad solicitada.')
          );
          return throwError(() => err);
        }),
        finalize(() => {
          this._updatingProductId.set(null);
        })
      );
  }

  /**
   * DELETE /public/cart/items/:productId — elimina un ítem del carrito.
   */
  public removeItem(productId: string): Observable<PublicCart> {
    if (!this.isBrowser) {
      return throwError(() => new Error('El carrito solo está disponible en el navegador.'));
    }

    this._updatingProductId.set(productId);
    this._error.set(null);

    return this.http
      .delete<PublicCart>(`${this.baseUrl}/cart/items/${encodeURIComponent(productId)}`, {
        headers: this.sessionHeaders(),
      })
      .pipe(
        tap((cart) => {
          this._cart.set(cart);
        }),
        catchError((err: unknown) => {
          this._error.set(
            this.extractErrorMessage(err, 'No se pudo eliminar el producto del carrito.')
          );
          return throwError(() => err);
        }),
        finalize(() => {
          this._updatingProductId.set(null);
        })
      );
  }

  /**
   * DELETE /public/cart — vacía todos los ítems del carrito actual.
   */
  public clearCart(): Observable<PublicCart> {
    if (!this.isBrowser) {
      return throwError(() => new Error('El carrito solo está disponible en el navegador.'));
    }

    this._loading.set(true);
    this._error.set(null);

    return this.http
      .delete<PublicCart>(`${this.baseUrl}/cart`, { headers: this.sessionHeaders() })
      .pipe(
        tap((cart) => {
          this._cart.set(cart);
        }),
        catchError((err: unknown) => {
          this._error.set(this.extractErrorMessage(err, 'No se pudo vaciar el carrito.'));
          return throwError(() => err);
        }),
        finalize(() => {
          this._loading.set(false);
        })
      );
  }

  /**
   * GET /public/payment-methods — lista los métodos de pago activos para checkout.
   */
  public getPaymentMethods(): Observable<PublicPaymentMethod[]> {
    return this.http
      .get<{ items: PublicPaymentMethod[] }>(`${this.baseUrl}/payment-methods`)
      .pipe(map((res) => res.items ?? []));
  }

  /**
   * POST /public/checkout — confirma el pedido, vacía el carrito local y cierra el drawer.
   */
  public submitCheckout(payload: CheckoutRequest): Observable<PublicOrderSummary> {
    if (!this.isBrowser) {
      return throwError(() => new Error('El checkout solo está disponible en el navegador.'));
    }

    this._loading.set(true);
    this._error.set(null);

    return this.http
      .post<PublicOrderSummary>(`${this.baseUrl}/checkout`, payload, {
        headers: this.sessionHeaders(),
      })
      .pipe(
        tap(() => {
          this._cart.set(this.createEmptyCart(this.getSessionId()));
          this._drawerOpen.set(false);
        }),
        catchError((err: unknown) => {
          this._error.set(this.extractErrorMessage(err, 'No se pudo confirmar tu pedido.'));
          return throwError(() => err);
        }),
        finalize(() => {
          this._loading.set(false);
        })
      );
  }

  /**
   * GET /public/orders/:orderNumber — consulta el resumen de una orden perteneciente a la sesión.
   */
  public getOrderByNumber(orderNumber: string): Observable<PublicOrderSummary> {
    if (!this.isBrowser) {
      return throwError(() => new Error('La consulta de pedidos solo está disponible en el navegador.'));
    }

    return this.http.get<PublicOrderSummary>(
      `${this.baseUrl}/orders/${encodeURIComponent(orderNumber.trim())}`,
      { headers: this.sessionHeaders() }
    );
  }

  public openDrawer(): void {
    this._drawerOpen.set(true);
  }

  public closeDrawer(): void {
    this._drawerOpen.set(false);
  }

  public toggleDrawer(): void {
    this._drawerOpen.update((open) => !open);
  }

  public clearError(): void {
    this._error.set(null);
  }

  private sessionHeaders(): HttpHeaders {
    return new HttpHeaders({
      'X-Cart-Session': this.getSessionId(),
    });
  }

  private createEmptyCart(sessionId: string): PublicCart {
    return {
      cartId: null,
      sessionId,
      items: [],
      itemCount: 0,
      subtotal: 0,
      currency: this.currency(),
      hasStockIssues: false,
    };
  }

  private generateUuidV4(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }

    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
      return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
    }

    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse && err.error?.message) {
      return Array.isArray(err.error.message)
        ? err.error.message.join(' · ')
        : String(err.error.message);
    }
    return fallback;
  }
}
