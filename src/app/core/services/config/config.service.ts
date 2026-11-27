import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import {
  AdminPaymentMethod,
  CreateNotificationRecipientRequest,
  Currency,
  NotificationChannelListResponse,
  NotificationRecipient,
  NotificationRecipientListQuery,
  NotificationRecipientListResponse,
  NotificationRecipientTypeListResponse,
  PublicBranding,
  SetRecipientStatusRequest,
  Setting,
  SettingListResponse,
  UpdateNotificationRecipientRequest,
  UpdatePaymentMethodRequest,
  UpdateSettingsRequest,
} from '../../models/config.models';

@Injectable({
  providedIn: 'root',
})
export class ConfigService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;
  private readonly baseUrl = `${this.apiUrl}/config`;

  // ==========================================================================
  // CONFIGURACIONES GENERALES Y BRANDING
  // ==========================================================================

  /**
   * GET /config/public — branding público sin autenticación ni token.
   */
  public getPublicBranding(): Observable<PublicBranding> {
    return this.http.get<PublicBranding>(`${this.baseUrl}/public`);
  }

  /**
   * GET /config/currencies — catálogo de monedas activas configuradas.
   * Requiere permiso CONFIG_VIEW.
   */
  public getCurrencies(): Observable<Currency[]> {
    return this.http
      .get<{ currencies: Currency[] }>(`${this.baseUrl}/currencies`)
      .pipe(map((r) => r.currencies));
  }

  /**
   * POST /config/logo — sube el logotipo institucional a Cloudinary.
   * Requiere permiso CONFIG_EDIT.
   */
  public uploadLogo(file: File): Observable<{ logoUrl: string }> {
    const fd = new FormData();
    fd.append('file', file, file.name);
    return this.http.post<{ logoUrl: string }>(`${this.baseUrl}/logo`, fd);
  }

  /**
   * DELETE /config/logo — elimina el logotipo personalizado y revierte al local.
   * Requiere permiso CONFIG_EDIT.
   */
  public deleteLogo(): Observable<{ logoUrl: null }> {
    return this.http.delete<{ logoUrl: null }>(`${this.baseUrl}/logo`);
  }

  /**
   * GET /config — devuelve la lista completa de configuraciones con metadatos y grupos.
   * Requiere permiso CONFIG_VIEW.
   */
  public getSettings(): Observable<SettingListResponse> {
    return this.http.get<SettingListResponse>(this.baseUrl);
  }

  /**
   * GET /config/:key — devuelve una configuración puntual por su clave.
   * No usar con las rutas de catálogo ('channels', 'recipient-types').
   * Requiere permiso CONFIG_VIEW.
   */
  public getSettingByKey(key: string): Observable<Setting> {
    return this.http.get<Setting>(`${this.baseUrl}/${key}`);
  }

  /**
   * PATCH /config — actualiza varias claves en una ÚNICA transacción atómica.
   * Enviar siempre todas las claves modificadas juntas: si una falla, ninguna se aplica.
   * Requiere permiso CONFIG_EDIT.
   */
  public updateSettings(items: UpdateSettingsRequest['settings']): Observable<SettingListResponse> {
    const payload: UpdateSettingsRequest = { settings: items };
    return this.http.patch<SettingListResponse>(this.baseUrl, payload);
  }

  // ==========================================================================
  // CONTACTOS DE NOTIFICACIÓN
  // ==========================================================================

  /**
   * GET /config/notification-recipients — lista los contactos de notificación.
   * Sin paginación. Requiere permiso CONFIG_VIEW.
   */
  public listRecipients(
    query: NotificationRecipientListQuery = {}
  ): Observable<NotificationRecipientListResponse> {
    let params = new HttpParams();
    if (query.isActive !== undefined && query.isActive !== null) {
      params = params.set('isActive', String(query.isActive));
    }
    return this.http.get<NotificationRecipientListResponse>(
      `${this.baseUrl}/notification-recipients`,
      { params }
    );
  }

  /**
   * GET /config/notification-recipients/:id — detalle de un contacto.
   * Requiere permiso CONFIG_VIEW.
   */
  public getRecipientById(id: string): Observable<NotificationRecipient> {
    return this.http.get<NotificationRecipient>(`${this.baseUrl}/notification-recipients/${id}`);
  }

  /**
   * POST /config/notification-recipients — crea un contacto.
   * Devuelve 409 si el (channel, contact) ya existe.
   * Requiere permiso CONFIG_EDIT.
   */
  public createRecipient(
    body: CreateNotificationRecipientRequest
  ): Observable<NotificationRecipient> {
    return this.http.post<NotificationRecipient>(`${this.baseUrl}/notification-recipients`, body);
  }

  /**
   * PATCH /config/notification-recipients/:id — actualiza contact y/o label.
   * label: null borra la etiqueta. contact no acepta null ni cadena vacía.
   * Requiere permiso CONFIG_EDIT.
   */
  public updateRecipient(
    id: string,
    body: UpdateNotificationRecipientRequest
  ): Observable<NotificationRecipient> {
    return this.http.patch<NotificationRecipient>(
      `${this.baseUrl}/notification-recipients/${id}`,
      body
    );
  }

  /**
   * PATCH /config/notification-recipients/:id/status — activa o desactiva el contacto.
   * Devuelve 409 si se intenta desactivar el último contacto activo.
   * Requiere permiso CONFIG_EDIT.
   */
  public setRecipientStatus(id: string, isActive: boolean): Observable<NotificationRecipient> {
    const payload: SetRecipientStatusRequest = { isActive };
    return this.http.patch<NotificationRecipient>(
      `${this.baseUrl}/notification-recipients/${id}/status`,
      payload
    );
  }

  // ==========================================================================
  // CATÁLOGOS DE SOPORTE
  // ==========================================================================

  /**
   * GET /config/channels — catálogo de canales activos (email, whatsapp).
   * Requiere permiso CONFIG_VIEW.
   */
  public listChannels(): Observable<NotificationChannelListResponse> {
    return this.http.get<NotificationChannelListResponse>(`${this.baseUrl}/channels`);
  }

  /**
   * GET /config/recipient-types — catálogo de tipos de destinatario activos.
   * Requiere permiso CONFIG_VIEW.
   */
  public listRecipientTypes(): Observable<NotificationRecipientTypeListResponse> {
    return this.http.get<NotificationRecipientTypeListResponse>(`${this.baseUrl}/recipient-types`);
  }

  // ==========================================================================
  // MÉTODOS DE PAGO
  // ==========================================================================

  /**
   * GET /config/payment-methods — lista los métodos de pago configurables.
   * Requiere permiso CONFIG_VIEW.
   */
  public listPaymentMethods(): Observable<AdminPaymentMethod[]> {
    return this.http
      .get<{ items: AdminPaymentMethod[] }>(`${this.baseUrl}/payment-methods`)
      .pipe(map((r) => r.items ?? []));
  }

  /**
   * PATCH /config/payment-methods/:id — actualiza instrucciones y/o estado de un método de pago.
   * Devuelve 409 si se intenta desactivar el último método de pago activo.
   * Requiere permiso CONFIG_EDIT.
   */
  public updatePaymentMethod(
    id: string,
    payload: UpdatePaymentMethodRequest
  ): Observable<AdminPaymentMethod> {
    return this.http.patch<AdminPaymentMethod>(`${this.baseUrl}/payment-methods/${id}`, payload);
  }
}
