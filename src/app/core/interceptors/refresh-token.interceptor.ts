import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { throwError, catchError, switchMap } from 'rxjs';
import { AuthState } from '../auth/auth.state';
import { TokenRefreshService } from '../auth/token-refresh.service';
import { TokenStoreService } from '../auth/token-store.service';
import { isPublicApiRequest } from './auth.interceptor';

/**
 * Encabezado interno para marcar una petición que ya fue reintentada con un nuevo token.
 * Evita bucles si un endpoint sigue respondiendo 401 aun con credenciales frescas.
 */
const RETRY_HEADER = 'X-JD-Refresh-Retried';

/**
 * Interceptor que captura respuestas HTTP 401 (Unauthorized) y ejecuta automáticamente
 * la rotación del par de tokens (accessToken y refreshToken) sin interrumpir la experiencia
 * del usuario.
 * 
 * Excluye endpoints públicos para no interferir con validaciones de credenciales ni crear bucles.
 */
export const refreshTokenInterceptor: HttpInterceptorFn = (req, next) => {
  const platformId = inject(PLATFORM_ID);
  const authState = inject(AuthState);
  const tokenRefreshService = inject(TokenRefreshService);
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((error: unknown) => {
      // Si no es un error HTTP o no estamos en el navegador, propagar de inmediato
      if (!(error instanceof HttpErrorResponse) || !isPlatformBrowser(platformId)) {
        return throwError(() => error);
      }

      // Solo interceptar errores 401
      if (error.status !== 401) {
        return throwError(() => error);
      }

      // Excluir endpoints de auth, catálogo público y branding público para no interferir
      // con la sesión ni redirigir visitantes públicos a /login
      if (isPublicApiRequest(req.url)) {
        return throwError(() => error);
      }

      // Si la petición ya fue reintentada una vez con un token nuevo y volvió a fallar 401,
      // cerrar sesión inmediatamente para evitar bucles
      if (req.headers.has(RETRY_HEADER)) {
        authState.clearSession();
        router.navigate(['/login']);
        return throwError(() => error);
      }

      const refreshToken = tokenStore.getRefreshToken();
      if (!refreshToken) {
        // No hay refresh token disponible: sesión caducada
        authState.clearSession();
        router.navigate(['/login']);
        return throwError(() => error);
      }

      // Compartir la rotación en curso mediante TokenRefreshService y reintentar la petición original
      return tokenRefreshService.refresh(refreshToken).pipe(
        switchMap((newAccessToken) => {
          const retryReq = req.clone({
            setHeaders: {
              Authorization: `Bearer ${newAccessToken}`,
              [RETRY_HEADER]: 'true',
            },
          });
          return next(retryReq);
        })
      );
    })
  );
};
