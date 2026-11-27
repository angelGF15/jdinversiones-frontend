import { HttpInterceptorFn } from '@angular/common/http';
import { inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { environment } from '../../../environments/environment';
import { TokenStoreService } from '../auth/token-store.service';

/**
 * Determina si una petición HTTP apunta a un endpoint público que no debe recibir
 * credenciales Bearer ni disparar rotación de refresh token.
 * Parsea la URL respecto a `environment.apiUrl` y valida coincidencia exacta/prefijo
 * sobre el pathname normalizado para evitar falsos positivos en segmentos o query params.
 */
export function isPublicApiRequest(url: string): boolean {
  try {
    const baseUrl = environment.apiUrl || 'http://localhost';
    const parsedUrl = new URL(url, baseUrl);
    let pathname = parsedUrl.pathname.replace(/\/{2,}/g, '/');

    const basePathname = new URL(baseUrl).pathname.replace(/\/+$/, '');
    if (basePathname && basePathname !== '/' && pathname.startsWith(`${basePathname}/`)) {
      pathname = pathname.slice(basePathname.length);
    }

    return (
      pathname === '/auth/login' ||
      pathname === '/auth/refresh' ||
      pathname === '/config/public' ||
      pathname.startsWith('/public/')
    );
  } catch {
    return false;
  }
}

/**
 * Interceptor que adjunta el encabezado 'Authorization: Bearer <token>' a las peticiones
 * HTTP salientes cuando existe un accessToken disponible en el navegador.
 * 
 * Excluye endpoints públicos de autenticación (/auth/login, /auth/refresh),
 * rutas del sitio público (/public/, /config/public) para no contaminar tráfico cacheable,
 * y peticiones que ya incluyan un encabezado de autorización explícito.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const platformId = inject(PLATFORM_ID);

  // En entorno servidor (SSR) o si ya tiene Authorization, dejar pasar
  if (!isPlatformBrowser(platformId) || req.headers.has('Authorization')) {
    return next(req);
  }

  // Omitir endpoints públicos de autenticación y catálogo/branding público
  if (isPublicApiRequest(req.url)) {
    return next(req);
  }

  const tokenStore = inject(TokenStoreService);
  const accessToken = tokenStore.getAccessToken();

  if (accessToken) {
    const clonedReq = req.clone({
      setHeaders: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    return next(clonedReq);
  }

  return next(req);
};
